#!/usr/bin/env python3
"""
A small stuck-at fault simulator for a gate-level netlist, written for this course.

It answers one question for the Design for Test topic: of all the places in a
design where a manufacturing defect could hold a signal at 0 or at 1, how many
does a given test catch? It is not a production test tool: it knows one kind
of fault, one kind of pattern, and nothing about timing.

What it does:
  1. Reads a Verilog netlist of library cells (as written by the place and
     route tool) and flattens it.
  2. Reads the logic function of every cell from the Liberty file.
  3. Lists one fault for every pin of every cell held at 0 and at 1, leaving
     out the clock network.
  4. Simulates the good design and every faulty design together, one bit of a
     large integer for each, and records which faults make a visible
     difference.

Three kinds of test are simulated:
  scan, random    Every flip-flop can be set and read directly. One pattern sets
                  all inputs and all flip-flops to random values, and reads all
                  outputs and what every flip-flop would capture.
  scan, computed  The same access, but each pattern is worked out by a solver to
                  expose one fault that is still uncaught. When the solver finds
                  no pattern, that is a proof that the fault cannot be caught
                  this way. Needs the python-sat package (in the project .venv).
  functional      Only the pins of the design are used. Inputs change at random
                  on every clock cycle and the outputs are read on every cycle.
"""

from __future__ import annotations

import copy
import random
import re
from dataclasses import dataclass, field
from pathlib import Path

from liberty_lite import cell_block, parse_group

TOKEN = re.compile(r"\\\S+|\d+'[bBhHdD][0-9a-fA-FxzXZ_]+|[A-Za-z_][\w$]*|\d+|[(){}\[\],;.:=]")


@dataclass
class Module:
    name: str
    ports: list[str] = field(default_factory=list)
    direction: dict[str, str] = field(default_factory=dict)
    width: dict[str, tuple[int, int]] = field(default_factory=dict)
    instances: list[tuple[str, str, dict[str, list[str]]]] = field(default_factory=list)
    assigns: list[tuple[list[str], list[str]]] = field(default_factory=list)

    def bits(self, name: str) -> list[str]:
        if name in self.width:
            msb, lsb = self.width[name]
            step = -1 if msb >= lsb else 1
            return [f"{name}[{i}]" for i in range(msb, lsb + step, step)]
        return [name]


def parse_modules(text: str) -> dict[str, Module]:
    """Parse a structural Verilog netlist into modules of instances."""
    text = re.sub(r"/\*.*?\*/|//[^\n]*|\(\*.*?\*\)", " ", text, flags=re.S)
    tokens = TOKEN.findall(text)
    pos = 0
    modules: dict[str, Module] = {}

    def name_of(token: str) -> str:
        return token[1:] if token.startswith("\\") else token

    def expression(module: Module) -> list[str]:
        """The bits of one connection, most significant first."""
        nonlocal pos
        token = tokens[pos]
        if token == "{":
            pos += 1
            out: list[str] = []
            while tokens[pos] != "}":
                out += expression(module)
                if tokens[pos] == ",":
                    pos += 1
            pos += 1
            return out
        pos += 1
        if "'" in token:
            width, value = token.split("'")
            digits = int(value[1:].replace("_", ""), {"b": 2, "h": 16, "d": 10}[value[0].lower()])
            return [f"1'b{(digits >> i) & 1}" for i in range(int(width) - 1, -1, -1)]
        name = name_of(token)
        if tokens[pos] == "[" and not token.startswith("\\"):
            pos += 1
            first = int(tokens[pos])
            pos += 1
            if tokens[pos] == ":":
                last = int(tokens[pos + 1])
                pos += 3
                step = -1 if first >= last else 1
                return [f"{name}[{i}]" for i in range(first, last + step, step)]
            pos += 1
            return [f"{name}[{first}]"]
        return module.bits(name)

    while pos < len(tokens):
        if tokens[pos] != "module":
            pos += 1
            continue
        module = Module(name_of(tokens[pos + 1]))
        pos += 2
        while tokens[pos] != ";":
            if tokens[pos] not in "(),":
                module.ports.append(name_of(tokens[pos]))
            pos += 1
        pos += 1
        while tokens[pos] != "endmodule":
            token = tokens[pos]
            if token in ("input", "output", "inout", "wire"):
                pos += 1
                width = None
                if tokens[pos] == "[":
                    width = (int(tokens[pos + 1]), int(tokens[pos + 3]))
                    pos += 5
                while tokens[pos] != ";":
                    if tokens[pos] != ",":
                        name = name_of(tokens[pos])
                        if width:
                            module.width[name] = width
                        if token != "wire":
                            module.direction[name] = token
                    pos += 1
                pos += 1
            elif token == "assign":
                pos += 1
                left = expression(module)
                assert tokens[pos] == "="
                pos += 1
                right = expression(module)
                assert tokens[pos] == ";"
                pos += 1
                module.assigns.append((left, right))
            else:
                kind, inst = name_of(token), name_of(tokens[pos + 1])
                assert tokens[pos + 2] == "(", (kind, inst)
                pos += 3
                pins: dict[str, list[str]] = {}
                while tokens[pos] != ")":
                    assert tokens[pos] == ".", tokens[pos - 3 : pos + 3]
                    pin = name_of(tokens[pos + 1])
                    pos += 3
                    pins[pin] = [] if tokens[pos] == ")" else expression(module)
                    assert tokens[pos] == ")"
                    pos += 1
                    if tokens[pos] == ",":
                        pos += 1
                pos += 2
                module.instances.append((kind, inst, pins))
        pos += 1
        modules[module.name] = module
    return modules


@dataclass
class Cell:
    kind: str
    name: str
    pins: dict[str, str]


def flatten(modules: dict[str, Module], top: str) -> tuple[list[Cell], dict[str, str]]:
    """Every library cell of the design with flat net names, and the aliases made by assign statements."""
    cells: list[Cell] = []
    alias: dict[str, str] = {}

    def walk(module: Module, prefix: str, bound: dict[str, str]) -> None:
        net = lambda bit: bit if bit.startswith("1'b") else bound.get(bit, prefix + bit)
        for left, right in module.assigns:
            for a, b in zip(left, right):
                alias[net(a)] = net(b)
        for kind, inst, pins in module.instances:
            if kind in modules:
                child = modules[kind]
                inner: dict[str, str] = {}
                for port, bits in pins.items():
                    for child_bit, parent_bit in zip(child.bits(port), bits):
                        inner[child_bit] = net(parent_bit)
                walk(child, f"{prefix}{inst}/", inner)
            else:
                assert all(len(bits) <= 1 for bits in pins.values()), (kind, inst)
                cells.append(Cell(kind, prefix + inst, {pin: net(bits[0]) for pin, bits in pins.items() if bits}))

    walk(modules[top], "", {})
    return cells, alias


@dataclass
class LibCell:
    inputs: list[str]
    #: output pin -> Python expression over the input pins (and IQ for a flip-flop)
    outputs: dict[str, str]
    #: for a flip-flop: the expression for the value it captures, and its clock pin
    next_state: str | None = None
    clock: str | None = None


def to_python(function: str) -> str:
    """A Liberty logic function as a Python expression on integers used as bit vectors."""
    out = function.replace("!", "~").replace("*", "&").replace("+", "|")
    assert "'" not in out and "^" not in out, function
    # A constant 1 is a 1 in every machine, not only in the good one: -1 has every bit set.
    return re.sub(r"(?<![\w.])1(?![\w.])", "(-1)", out)


def read_library(lib_text: str, kinds: set[str]) -> dict[str, LibCell]:
    library: dict[str, LibCell] = {}
    for kind in kinds:
        group = parse_group(cell_block(lib_text, kind))
        cell = LibCell([], {})
        ff = group.first("ff")
        if ff:
            cell.next_state = to_python(ff.attrs["next_state"])
            assert "preset" not in ff.attrs, kind
            if "clear" in ff.attrs:
                # A reset pin acts at once on a real flip-flop. Here it acts at the next clock edge,
                # which is the same thing for a test that holds reset for whole clock cycles.
                cell.next_state = f"({cell.next_state}) & ~({to_python(ff.attrs['clear'])})"
            cell.clock = ff.attrs["clocked_on"].strip("()")
        for pin in group.find("pin"):
            direction = pin.attrs.get("direction")
            if direction == "input":
                cell.inputs.append(pin.args[0])
            elif direction == "output":
                function = pin.attrs.get("function", "")
                if function in ("IQ", "IQ_N"):
                    cell.outputs[pin.args[0]] = function
                elif function:
                    cell.outputs[pin.args[0]] = to_python(function)
        library[kind] = cell
    return library


class Formula:
    """Logic written as clauses for a solver. Variable 1 is always true, and equal gates are built once.

    `mark` and `rewind` take the formula back to an earlier state, so that the good design is written
    once and each faulty copy is added to it, solved and removed again.
    """

    def __init__(self):
        self.count = 1
        self.gates: dict[tuple, int] = {}
        self.order: list[tuple] = []
        self.clauses: list[list[int]] = [[1]]

    def new(self) -> int:
        self.count += 1
        return self.count

    def mark(self) -> tuple[int, int, int]:
        return self.count, len(self.order), len(self.clauses)

    def rewind(self, mark: tuple[int, int, int]) -> None:
        self.count = mark[0]
        for key in self.order[mark[1]:]:
            del self.gates[key]
        del self.order[mark[1]:]
        del self.clauses[mark[2]:]

    def signal(self, value) -> "Signal":
        """Liberty functions may hand back a plain constant: an odd number is true, an even one false."""
        return value if isinstance(value, Signal) else Signal(self, 1 if value & 1 else -1)

    def both(self, a: int, b: int) -> int:
        if a == -1 or b == -1 or a == -b:
            return -1
        if a == 1 or a == b:
            return b
        if b == 1:
            return a
        key = (min(a, b), max(a, b))
        if key not in self.gates:
            v = self.new()
            self.clauses += ([-v, a], [-v, b], [v, -a, -b])
            self.gates[key] = v
            self.order.append(key)
        return self.gates[key]

    def differ(self, a: int, b: int) -> int:
        if a == b:
            return -1
        if a == -b:
            return 1
        if abs(a) == 1:
            return -b if a == 1 else b
        if abs(b) == 1:
            return -a if b == 1 else a
        sign = (1 if a > 0 else -1) * (1 if b > 0 else -1)
        a, b = abs(a), abs(b)
        key = ("differ", min(a, b), max(a, b))
        if key not in self.gates:
            v = self.new()
            self.clauses += ([-v, a, b], [-v, -a, -b], [v, -a, b], [v, a, -b])
            self.gates[key] = v
            self.order.append(key)
        return sign * self.gates[key]


class Signal:
    """One wire inside a Formula. It takes ~, & and |, so the Liberty functions run on it unchanged."""

    __slots__ = ("formula", "lit")

    def __init__(self, formula: Formula, lit: int):
        self.formula = formula
        self.lit = lit

    def __invert__(self) -> "Signal":
        return Signal(self.formula, -self.lit)

    def __and__(self, other) -> "Signal":
        return Signal(self.formula, self.formula.both(self.lit, self.formula.signal(other).lit))

    def __or__(self, other) -> "Signal":
        return ~(~self & ~self.formula.signal(other))

    __rand__ = __and__
    __ror__ = __or__


class Design:
    """A flat netlist ready for simulation, with one fault for each pin held at 0 and at 1."""

    def __init__(self, netlist: Path, lib: Path, top: str, clock: str):
        modules = parse_modules(netlist.read_text())
        cells, alias = flatten(modules, top)
        self.library = read_library(lib.read_text(), {c.kind for c in cells})
        self.top = modules[top]
        resolve = lambda n: resolve(alias[n]) if n in alias else n

        self.inputs = [b for p in self.top.ports if self.top.direction[p] == "input" and p != clock for b in self.top.bits(p)]
        self.outputs = [(b, resolve(b)) for p in self.top.ports if self.top.direction[p] == "output" for b in self.top.bits(p)]

        # The clock network: everything between the clock pin of the design and the clock pins of the flip-flops.
        clock_nets = {clock}
        grew = True
        while grew:
            grew = False
            for c in cells:
                lib_cell = self.library[c.kind]
                wired = [c.pins[p] for p in lib_cell.inputs if p in c.pins]
                if lib_cell.next_state is None and wired and all(n in clock_nets for n in wired):
                    for out in lib_cell.outputs:
                        if out in c.pins and c.pins[out] not in clock_nets:
                            clock_nets.add(c.pins[out])
                            grew = True
        # A clock cell is one fed only by the clock. That takes in the buffers of the clock tree and the
        # cells the tree builder hangs on a branch as a balancing load, whose outputs go nowhere.
        self.clock_cells = [
            c
            for c in cells
            if self.library[c.kind].next_state is None
            and (wired := [c.pins[p] for p in self.library[c.kind].inputs if p in c.pins])
            and all(n in clock_nets for n in wired)
        ]
        skip = {c.name for c in self.clock_cells}

        self.flops = [c for c in cells if self.library[c.kind].next_state is not None]
        logic = [c for c in cells if self.library[c.kind].next_state is None and c.name not in skip and self.library[c.kind].outputs]

        # Order the logic so that every cell comes after the cells that drive it.
        driver = {c.pins[o]: c for c in logic for o in self.library[c.kind].outputs if o in c.pins}
        order: list[Cell] = []
        state: dict[str, int] = {}
        for start in logic:
            stack = [(start, False)]
            while stack:
                cell, done = stack.pop()
                if done:
                    state[cell.name] = 2
                    order.append(cell)
                    continue
                if state.get(cell.name):
                    continue
                state[cell.name] = 1
                stack.append((cell, True))
                for pin in self.library[cell.kind].inputs:
                    source = driver.get(cell.pins.get(pin, ""))
                    if source and not state.get(source.name):
                        stack.append((source, False))
        self.logic = order

        # One fault for each pin of each cell held at 0 and held at 1. Machine 0 is the good design.
        self.faults: list[tuple[str, str, int]] = []
        self.force: dict[tuple[str, str], tuple[int, int]] = {}
        for c in self.logic + self.flops:
            lib_cell = self.library[c.kind]
            for pin in lib_cell.inputs + list(lib_cell.outputs):
                if pin not in c.pins or pin == lib_cell.clock:
                    continue
                zero = 1 << (len(self.faults) + 1)
                self.faults.append((c.name, pin, 0))
                one = 1 << (len(self.faults) + 1)
                self.faults.append((c.name, pin, 1))
                self.force[(c.name, pin)] = (zero, one)
        self.machines = len(self.faults) + 1
        self.mask = (1 << self.machines) - 1

        self._functions = {
            kind: {out: eval(f"lambda {', '.join(cell.inputs) or '_=0'}: {expr}") for out, expr in cell.outputs.items()}
            for kind, cell in self.library.items()
            if cell.next_state is None
        }
        self._captures = {
            kind: eval(f"lambda IQ, {', '.join(p for p in cell.inputs if p != cell.clock)}: {cell.next_state}")
            for kind, cell in self.library.items()
            if cell.next_state is not None
        }

    def only(self, keep: list[int]) -> "Design":
        """The same design with a shorter fault list: the faults at these positions, in this order."""
        small = copy.copy(self)
        small.faults = [self.faults[i] for i in keep]
        small.force = {key: (0, 0) for key in self.force}
        for place, (name, pin, value) in enumerate(small.faults):
            zero, one = small.force[(name, pin)]
            bit = 1 << (place + 1)
            small.force[(name, pin)] = (zero, one | bit) if value else (zero | bit, one)
        small.machines = len(small.faults) + 1
        small.mask = (1 << small.machines) - 1
        return small

    def _pin(self, cell: Cell, pin: str, value: int) -> int:
        zero, one = self.force[(cell.name, pin)]
        return (value & ~zero) | one

    def evaluate(self, values: dict[str, int]) -> dict[str, int]:
        """Settle the logic. `values` holds every input and every flip-flop output, for all machines at once."""
        mask = self.mask
        values["1'b0"], values["1'b1"] = 0, mask
        for c in self.logic:
            lib_cell = self.library[c.kind]
            args = [self._pin(c, p, values.get(c.pins[p], 0)) if p in c.pins else 0 for p in lib_cell.inputs]
            for out, fn in self._functions[c.kind].items():
                if out in c.pins:
                    values[c.pins[out]] = self._pin(c, out, fn(*args) & mask)
        return values

    def captured(self, values: dict[str, int], held: dict[str, int]) -> dict[str, int]:
        """What every flip-flop takes in at the next clock edge."""
        out: dict[str, int] = {}
        for c in self.flops:
            lib_cell = self.library[c.kind]
            args = [self._pin(c, p, values.get(c.pins[p], 0)) for p in lib_cell.inputs if p != lib_cell.clock]
            out[c.name] = self._captures[c.kind](held[c.name], *args) & self.mask
        return out

    def drive(self, held: dict[str, int]) -> dict[str, int]:
        """The nets driven by flip-flop outputs, from the value each flip-flop holds."""
        values: dict[str, int] = {}
        for c in self.flops:
            for out, function in self.library[c.kind].outputs.items():
                if out in c.pins:
                    q = held[c.name] if function == "IQ" else ~held[c.name] & self.mask
                    values[c.pins[out]] = self._pin(c, out, q)
        return values

    def differs(self, value: int) -> int:
        """The machines whose value is not that of the good design."""
        return value ^ (self.mask if value & 1 else 0)

    def scan_test(self, patterns: int, checkpoints: list[int], seed: int = 1, fixed: dict[str, int] | None = None) -> tuple[list[int], int]:
        """Random scan patterns. Returns the faults caught after each checkpoint, and the final set.

        `fixed` names input pins that are held at one value for the whole test, such as a reset.
        """
        rng = random.Random(seed)
        caught = 0
        counts = []
        spread = lambda: self.mask if rng.getrandbits(1) else 0
        fixed = {name: self.mask if bit else 0 for name, bit in (fixed or {}).items()}
        for n in range(1, patterns + 1):
            held = {c.name: spread() for c in self.flops}
            caught |= self._scan(held, {name: fixed[name] if name in fixed else spread() for name in self.inputs})
            if n in checkpoints:
                counts.append(bin(caught >> 1).count("1"))
        return counts, caught

    def _scan(self, held: dict[str, int], inputs: dict[str, int]) -> int:
        """One scan pattern on every machine at once: load, one clock edge, read. Returns the machines found out."""
        values = self.drive(held)
        values.update(inputs)
        self.evaluate(values)
        wrong = 0
        for _, net in self.outputs:
            wrong |= self.differs(values.get(net, 0))
        for value in self.captured(values, held).values():
            wrong |= self.differs(value)
        return wrong

    def scan_pattern(self, held: dict[str, bool], inputs: dict[str, bool]) -> int:
        """One given scan pattern: a bit for every flip-flop and for every input pin."""
        return self._scan(
            {name: self.mask if bit else 0 for name, bit in held.items()},
            {name: self.mask if bit else 0 for name, bit in inputs.items()},
        )

    def _observe(self, formula: "Formula", held: dict, inputs: dict, fault: tuple[str, str, int] | None) -> list:
        """The same scan pattern as `_scan`, built as logic for a solver instead of run on numbers."""
        true, false = formula.signal(-1), formula.signal(0)

        def pin(cell: Cell, name: str, value):
            if fault and fault[0] == cell.name and fault[1] == name:
                return true if fault[2] else false
            return value

        values = {"1'b0": false, "1'b1": true}
        for c in self.flops:
            for out, function in self.library[c.kind].outputs.items():
                if out in c.pins:
                    values[c.pins[out]] = pin(c, out, held[c.name] if function == "IQ" else ~held[c.name])
        values.update(inputs)
        for c in self.logic:
            lib_cell = self.library[c.kind]
            args = [pin(c, p, values.get(c.pins[p], false)) if p in c.pins else false for p in lib_cell.inputs]
            for out, fn in self._functions[c.kind].items():
                if out in c.pins:
                    values[c.pins[out]] = pin(c, out, formula.signal(fn(*args)))
        seen = [values.get(net, false) for _, net in self.outputs]
        for c in self.flops:
            lib_cell = self.library[c.kind]
            args = [pin(c, p, values.get(c.pins[p], false)) for p in lib_cell.inputs if p != lib_cell.clock]
            seen.append(formula.signal(self._captures[c.kind](held[c.name], *args)))
        return seen, values

    def computed_patterns(self, caught: int = 0, progress=None) -> dict:
        """Work out a scan pattern for every fault not yet caught, or prove that no pattern can catch it.

        For each fault, a solver is asked for a setting of the flip-flops and the input pins that makes the
        faulty design answer differently from the good one. Every pattern it finds is then run through the
        simulator, which checks the solver and catches whatever other faults the same pattern happens to expose.

        Returns the patterns, the number of faults caught after each one, the final set, and the faults proved
        impossible to catch (as positions in `faults`). Each impossible fault comes with whether the wire it
        sits on can ever carry the opposite value: if it cannot, the fault changes nothing at all.
        `progress`, if given, is called now and then with the fault reached and the two counts so far.
        """
        from pysat.solvers import Cadical153

        formula = Formula()
        held = {c.name: Signal(formula, formula.new()) for c in self.flops}
        inputs = {name: Signal(formula, formula.new()) for name in self.inputs}
        good, good_values = self._observe(formula, held, inputs, None)
        good_only = formula.mark()
        # One solver holds the good design alone and answers which values a wire can take.
        wires = Cadical153(bootstrap_with=formula.clauses)
        pins = {c.name: c.pins for c in self.logic + self.flops}
        patterns, counts, impossible = [], [], []
        for i, fault in enumerate(self.faults):
            if progress and i % 500 == 0:
                progress(i, len(patterns), len(impossible))
            if (caught >> (i + 1)) & 1:
                continue
            # The faulty copy shares every gate the fault cannot reach with the good design. It gets a
            # solver of its own: one that kept every earlier copy took seconds for each fault.
            bad, _ = self._observe(formula, held, inputs, fault)
            differences = [formula.differ(g.lit, b.lit) for g, b in zip(good, bad)]
            formula.clauses.append([d for d in differences if d != -1])
            model = None
            if formula.clauses[-1]:
                with Cadical153(bootstrap_with=formula.clauses) as solver:
                    model = solver.get_model() if solver.solve() else None
            formula.rewind(good_only)
            if model is None:
                wire = good_values[pins[fault[0]][fault[1]]].lit
                opposite = -wire if fault[2] else wire
                impossible.append({"fault": i, "wire_can_differ": bool(wires.solve(assumptions=[opposite]))})
                continue
            bit = lambda signal: model[abs(signal.lit) - 1] > 0
            pattern = ({name: bit(s) for name, s in held.items()}, {name: bit(s) for name, s in inputs.items()})
            wrong = self.scan_pattern(*pattern)
            assert (wrong >> (i + 1)) & 1, f"the solver and the simulator disagree on {fault}"
            caught |= wrong
            patterns.append(pattern)
            counts.append(bin(caught >> 1).count("1"))
        return {"patterns": patterns, "counts": counts, "caught": caught, "impossible": impossible}

    def good_response(self, held: dict[str, bool], inputs: dict[str, bool]) -> tuple[dict[str, int], dict[str, int]]:
        """What the fault-free design answers to one scan pattern: its output pins, and what every flip-flop captures."""
        state = {name: self.mask if bit else 0 for name, bit in held.items()}
        values = self.drive(state)
        values.update({name: self.mask if bit else 0 for name, bit in inputs.items()})
        self.evaluate(values)
        outputs = {name: values.get(net, 0) & 1 for name, net in self.outputs}
        return outputs, {name: value & 1 for name, value in self.captured(values, state).items()}

    def functional_test(self, cycles: int, checkpoints: list[int], reset: str, seed: int = 1) -> tuple[list[int], int]:
        """Random inputs on the pins only, reading the outputs on every cycle, after one cycle of reset."""
        rng = random.Random(seed)
        caught = 0
        counts = []
        held = {c.name: 0 for c in self.flops}
        for n in range(1, cycles + 1):
            values = self.drive(held)
            for name in self.inputs:
                values[name] = self.mask if rng.getrandbits(1) else 0
            values[reset] = self.mask if n == 1 else 0
            self.evaluate(values)
            for _, net in self.outputs:
                caught |= self.differs(values.get(net, 0))
            held = self.captured(values, held)
            if n in checkpoints:
                counts.append(bin(caught >> 1).count("1"))
        return counts, caught

    def run(self, inputs_by_cycle: list[dict[str, int]]) -> list[dict[str, int]]:
        """The good design alone, for checking the simulator: outputs on every cycle."""
        held = {c.name: 0 for c in self.flops}
        seen = []
        for inputs in inputs_by_cycle:
            values = self.drive(held)
            for name in self.inputs:
                values[name] = self.mask if inputs.get(name, 0) else 0
            self.evaluate(values)
            seen.append({name: values.get(net, 0) & 1 for name, net in self.outputs})
            held = self.captured(values, held)
        return seen
