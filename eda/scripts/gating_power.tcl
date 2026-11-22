# Report the power, the timing and every flip-flop of one finished layout,
# for the comparison of a design with and without clock gating.
#
# Run inside the OpenROAD flow image with this directory mounted:
#   /r    the results of the flow for the design (6_final.odb, .sdc, .spef)
#
# Switching activity is the timer's default: every input changes on one clock
# cycle in ten, and the activity of everything behind the inputs is worked out
# from that through the logic.

set platform /OpenROAD-flow-scripts/flow/platforms/sky130hd
read_liberty $platform/lib/sky130_fd_sc_hd__tt_025C_1v80.lib
read_db /r/6_final.odb
read_sdc /r/6_final.sdc
read_spef /r/6_final.spef

puts "PERIOD [get_property [lindex [all_clocks] 0] period]"
puts "SLACK [sta::worst_slack -max]"
report_clock_min_period
report_power
report_design_area

set block [ord::get_db_block]
set die [$block getDieArea]
puts "DIE [$die xMin] [$die yMin] [$die xMax] [$die yMax]"

# The flip-flops a clock net reaches, directly or through clock buffers.
proc flops_on { net } {
  set found {}
  set todo [list $net]
  while { [llength $todo] } {
    set n [lindex $todo 0]
    set todo [lrange $todo 1 end]
    foreach t [$n getITerms] {
      if { ![$t isInputSignal] } { continue }
      set inst [$t getInst]
      set master [[$inst getMaster] getName]
      if { [string match "*df*" $master] } {
        lappend found [$inst getName]
      } elseif { [string match "*buf*" $master] || [string match "*inv*" $master] } {
        foreach o [$inst getITerms] {
          if { [$o isOutputSignal] && [$o getNet] ne "NULL" } { lappend todo [$o getNet] }
        }
      }
    }
  }
  return $found
}

# Every clock gating cell, with the flip-flops its gated clock reaches.
set gated [dict create]
set enable_pins {}
set live_gates {}
foreach i [$block getInsts] {
  set master [[$i getMaster] getName]
  if { ![string match "*dlclkp*" $master] } { continue }
  set name [$i getName]
  set enable ""
  set constant 0
  foreach t [$i getITerms] {
    if { [[$t getMTerm] getName] ne "GATE" || [$t getNet] eq "NULL" } { continue }
    set enable [[$t getNet] getName]
    # An enable driven by a tie cell never changes: the gate is always shut or always open.
    foreach d [[$t getNet] getITerms] {
      if { [$d isOutputSignal] && [string match "*conb*" [[[$d getInst] getMaster] getName]] } { set constant 1 }
    }
  }
  set n 0
  foreach t [$i getITerms] {
    if { [[$t getMTerm] getName] ne "GCLK" || [$t getNet] eq "NULL" } { continue }
    foreach inst [flops_on [$t getNet]] {
      dict set gated $inst $name
      incr n
    }
  }
  # The activity property is "transitions per second, share of time high, where the figure came from".
  set act [get_property [get_pins $name/GCLK] activity]
  set clk_act [get_property [get_pins $name/CLK] activity]
  puts "GATE $name $master $n $enable [lindex $act 0] [lindex $clk_act 0] $constant"
  if { !$constant } {
    lappend enable_pins [get_pins $name/GATE]
    lappend live_gates $name
  }
}

foreach i [$block getInsts] {
  set master [[$i getMaster] getName]
  set kind ""
  if { [string match "*dlclkp*" $master] } {
    set kind gate
  } elseif { [string match "*df*" $master] } {
    set kind flop
  } elseif { [string match "sky130_fd_sc_hd__clk*" $master] } {
    set kind clock
  } else {
    continue
  }
  set name [$i getName]
  set bb [$i getBBox]
  set p [sta::instance_power [get_cells $name] [sta::cmd_scene]]
  set by [expr {[dict exists $gated $name] ? [dict get $gated $name] : "-"}]
  puts "CELL $kind $name $master [$bb xMin] [$bb yMin] [$bb xMax] [$bb yMax] [lindex $p 0] [lindex $p 1] [lindex $p 2] $by"
}

# The same design if every enable were high on one clock cycle in 32, which is
# what a program that writes one of 32 registers on every cycle would do.
if { [llength $enable_pins] } {
  set_power_activity -pins $enable_pins -activity [expr { 2.0 / 32 }] -duty [expr { 1.0 / 32 }]
  puts "WHATIF one cycle in 32"
  report_power
  set g [lindex $live_gates 0]
  puts "WHATIF_ACTIVITY [lindex [get_property [get_pins $g/GCLK] activity] 0] [lindex [get_property [get_pins $g/CLK] activity] 0]"
}
