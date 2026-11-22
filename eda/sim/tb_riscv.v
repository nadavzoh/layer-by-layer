// Runs a short program on the unmodified riscv32i core (module riscv) and prints
// one line per clock cycle, sampled after the logic has settled and before the
// rising edge. The instruction and data memories are outside the core, as in the
// design the flow builds, so the testbench supplies both.
`timescale 1ns/1ps
module tb;
  reg         clk = 0, reset = 1;
  wire [31:0] pc, aluout, writedata;
  wire        memwrite, memread, suspend;
  reg  [31:0] rom [0:63];
  reg  [31:0] ram [0:63];
  wire [31:0] instr    = rom[pc[7:2]];
  wire [31:0] readdata = ram[aluout[7:2]];
  integer     cycle, i;

  riscv dut (.clk(clk), .reset(reset), .pc(pc), .instr(instr), .memwrite(memwrite),
             .aluout(aluout), .writedata(writedata), .readdata(readdata),
             .memread(memread), .suspend(suspend));

  always @(posedge clk) if (memwrite) ram[aluout[7:2]] <= writedata;

  initial begin
    $readmemh("program.hex", rom);
    for (i = 0; i < 64; i = i + 1) ram[i] = 0;
    #2 reset = 0;
    for (cycle = 0; cycle < `CYCLES; cycle = cycle + 1) begin
      #4;
      $display("CYCLE %0d pc=%h instr=%h regwrite=%b alusrc=%b memwrite=%b memread=%b memtoreg=%b branch=%b pcsrc=%b storepc=%b alu2src=%b alucontrol=%b imm=%b rs1=%0d rs2=%0d rd=%0d srca=%h rs2val=%h signimm=%h pcextimm=%h srcb=%h aluout=%h eq=%b lt=%b gt=%b readdata=%h wdata=%h pcsum=%h pcimmsum=%h pcnext=%h suspend=%b",
               cycle, pc, instr, dut.regwrite, dut.alusrc, memwrite, memread, dut.memtoreg, dut.branch, dut.pcsrc, dut.storepc, dut.alu2src,
               dut.alucontrol, dut.imm, dut.dp.rs1, instr[24:20], instr[11:7], dut.dp.srca2, dut.dp.writedata, dut.dp.signimm, dut.dp.pcext_imm,
               dut.dp.srcb, aluout, dut.eq, dut.lt, dut.gt, readdata, dut.dp.result2, dut.dp.pcsum, dut.dp.pcimm_sum, dut.dp.pcnext, suspend);
      clk = 1; #1;
      $display("STATE %0d x1=%h x2=%h x3=%h mem0=%h", cycle, dut.dp.rf.rf[1], dut.dp.rf.rf[2], dut.dp.rf.rf[3], ram[0]);
      clk = 0;
    end
    $finish;
  end
endmodule
