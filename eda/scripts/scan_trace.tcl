# Report one finished layout for the Design for Test topic: its size and timing,
# every flip-flop, and, when the design has scan, the order of every scan chain
# and what the timer says about the scan paths.
#
# Run inside the OpenROAD flow image with this directory mounted:
#   /r    the results of the flow for the design (6_final.odb, .sdc, .spef)

set platform /OpenROAD-flow-scripts/flow/platforms/sky130hd
read_liberty $platform/lib/sky130_fd_sc_hd__tt_025C_1v80.lib
read_db /r/6_final.odb
read_sdc /r/6_final.sdc
read_spef /r/6_final.spef

puts "PERIOD [get_property [lindex [all_clocks] 0] period]"
puts "SETUP [sta::worst_slack -max]"
puts "HOLD [sta::worst_slack -min]"
report_clock_min_period
report_power
report_design_area

set block [ord::get_db_block]
set die [$block getDieArea]
puts "DIE [$die xMin] [$die yMin] [$die xMax] [$die yMax]"

# The pin that drives a net, or nothing when a pin of the design drives it.
proc driver { net } {
  foreach t [$net getITerms] {
    if { [$t isOutputSignal] } { return $t }
  }
  return ""
}

# Every flip-flop. For a scan flip-flop, walk back from its scan input through
# any buffers to what feeds it: the output of the flip-flop before it in the
# chain, or the scan input pin of the design.
set scan_pins {}
foreach i [$block getInsts] {
  set master [[$i getMaster] getName]
  if { ![string match "*df*" $master] } { continue }
  set name [$i getName]
  set bb [$i getBBox]
  set from "-"
  set buffers 0
  set scd [$i findITerm SCD]
  if { $scd ne "NULL" && [$scd getNet] ne "NULL" } {
    lappend scan_pins $name
    set net [$scd getNet]
    while { 1 } {
      set d [driver $net]
      if { $d eq "" } {
        set from "PIN:[[lindex [$net getBTerms] 0] getName]"
        break
      }
      set source [$d getInst]
      if { [string match "*df*" [[$source getMaster] getName]] } {
        set from [$source getName]
        break
      }
      incr buffers
      set net [[$source findITerm A] getNet]
    }
  }
  puts "FLOP $name $master [$bb xMin] [$bb yMin] [$bb xMax] [$bb yMax] $from $buffers"
}

# Every pin of the design, with where it sits on the edge of the die. For an
# output, walk back through any buffers: if a flip-flop drives it, name the
# flip-flop. A scan chain ends at such a pin.
foreach b [$block getBTerms] {
  set name [$b getName]
  set box [$b getBBox]
  set net [$b getNet]
  set from "-"
  set buffers 0
  if { [$b getIoType] eq "OUTPUT" && $net ne "NULL" } {
    while { 1 } {
      set d [driver $net]
      if { $d eq "" } { break }
      set source [$d getInst]
      set master [[$source getMaster] getName]
      if { [string match "*df*" $master] } {
        set from [$source getName]
        break
      }
      if { ![string match "*buf*" $master] } { break }
      incr buffers
      set net [[$source findITerm A] getNet]
    }
  }
  puts "PORT $name [$b getIoType] [$box xMin] [$box yMin] [$box xMax] [$box yMax] $from $buffers"
}

# Hold buffers the flow added, by name.
set hold 0
foreach i [$block getInsts] {
  if { [string match "hold*" [$i getName]] } { incr hold }
}
puts "HOLDBUFFERS $hold"

puts "SETUPPATH begin"
report_checks -path_delay max -digits 3
puts "SETUPPATH end"

# The least hold margin among the paths that end at a pin of one kind on the flip-flops.
proc worst_hold { pins } {
  set worst none
  foreach end [find_timing_paths -path_delay min -through $pins -group_path_count 100000 -unique_paths_to_endpoint] {
    set s [get_property $end slack]
    if { $worst eq "none" || $s < $worst } { set worst $s }
  }
  return $worst
}

set data_pins {}
foreach i [$block getInsts] {
  if { [string match "*df*" [[$i getMaster] getName]] } { lappend data_pins [get_pins [$i getName]/D] }
}
puts "DATAHOLD [worst_hold $data_pins]"

if { [llength $scan_pins] } {
  # The scan path with the least hold margin: from one flip-flop to the scan input of the next.
  set pins {}
  set enables {}
  foreach name $scan_pins {
    lappend pins [get_pins $name/SCD]
    lappend enables [get_pins $name/SCE]
  }
  puts "SCANHOLD [worst_hold $pins]"
  puts "SCANPATH begin"
  report_checks -path_delay min -through $pins -format full_clock_expanded -digits 3
  puts "SCANPATH end"
  # Is the scan enable wire timed at all? Only if a constraint mentions the pin it comes from.
  puts "ENABLEPATH begin"
  report_checks -path_delay max -through $enables -digits 3
  puts "ENABLEPATH end"
}
