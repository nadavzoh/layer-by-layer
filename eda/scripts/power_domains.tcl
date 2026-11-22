# Load the power intent of sleepy_top, floorplan it with one region for the
# block that can be switched off, place it, and write down what the tool added.
#
# Run inside the OpenROAD flow image with these directories mounted:
#   /d    eda/designs/sleepy_top (the wrapper RTL and sleepy_top.upf)
#   /g    the results of the flow for gcd (1_2_yosys.v is the synthesized block)
#   /out  holds top_syn.v, the synthesized wrapper, and receives the outputs
#
# The flow stops at placement. The open library has no power switch cell, so
# the switch stays a statement in the power intent, and no second supply rail
# is built.

set platform /OpenROAD-flow-scripts/flow/platforms/sky130hd
read_liberty $platform/lib/sky130_fd_sc_hd__tt_025C_1v80.lib
read_lef $platform/lef/sky130_fd_sc_hd.tlef
read_lef $platform/lef/sky130_fd_sc_hd_merged.lef
read_verilog /out/top_syn.v
read_verilog /g/1_2_yosys.v
link_design sleepy_top

set block [ord::get_db_block]
puts "BEFORE cells [llength [$block getInsts]] ports [llength [$block getBTerms]]"

read_upf -file /d/sleepy_top.upf
source /out/area.tcl
set_domain_area PD_GCD -area $domain_area
initialize_floorplan -die_area $die_area -core_area $core_area -site unithd
source $platform/make_tracks.tcl
puts "AFTER cells [llength [$block getInsts]] ports [llength [$block getBTerms]]"

place_pins -hor_layers met3 -ver_layers met2
global_placement -density 0.7 -pad_left 1 -pad_right 1
detailed_placement
check_placement

# Timing and power as the flow estimates them before routing.
create_clock -name clk -period $clock_period [get_ports clk]
set_input_delay [expr {$clock_period * 0.2}] -clock clk [get_ports {a* b* start reset}]
set_output_delay [expr {$clock_period * 0.2}] -clock clk [all_outputs]
source $platform/setRC.tcl
estimate_parasitics -placement
report_power

set die [$block getDieArea]
set core [$block getCoreArea]
puts "DIE [$die xMin] [$die yMin] [$die xMax] [$die yMax]"
puts "CORE [$core xMin] [$core yMin] [$core xMax] [$core yMax]"
foreach r [$block getRegions] {
  foreach b [$r getBoundaries] { puts "REGION [$r getName] [$b xMin] [$b yMin] [$b xMax] [$b yMax]" }
}
foreach pd [$block getPowerDomains] { puts "DOMAIN [$pd getName] [$pd getElements]" }
foreach i [$block getInsts] {
  set bb [$i getBBox]
  set g [$i getGroup]
  set domain [expr {$g ne "NULL" ? [$g getName] : "PD_TOP"}]
  set sta_inst [get_cells [$i getName]]
  set leak 0
  catch {
    # Internal, switching, leakage, total: in watts.
    set leak [lindex [sta::instance_power $sta_inst [sta::cmd_scene]] 2]
  }
  puts "INST [$i getName] [[$i getMaster] getName] [$bb xMin] [$bb yMin] [$bb xMax] [$bb yMax] $domain $leak"
}
foreach t [$block getBTerms] {
  set loc [$t getFirstPinLocation]
  puts "PIN [$t getName] [$t getIoType] [lindex $loc 1] [lindex $loc 2]"
}
foreach i [$block getInsts] {
  if { [string match "*lpflow_inputiso*" [[$i getMaster] getName]] } {
    foreach t [$i getITerms] {
      if { [$t getNet] ne "NULL" } { puts "ISO [$i getName] [[$t getMTerm] getName] [[$t getNet] getName]" }
    }
  }
}

write_upf /out/written.upf
write_verilog /out/placed.v
write_def /out/placed.def
