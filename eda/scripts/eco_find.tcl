# Ask the timer for a repair and write it out as a change list.
#
# Run inside the OpenROAD flow image with these directories mounted:
#   /pdk  the Liberty libraries
#   /r    the results of the flow for one design
#   /eco  the files of this change: new.sdc goes in, changes.tcl comes out

# The violations are in the slow scene, so the slow library is the one to load.
read_liberty /pdk/sky130_fd_sc_hd__ss_100C_1v60.lib

# The routed layout as it was before the filler cells went in, with the
# wires the flow extracted and the constraints that now apply.
read_db /r/5_2_route.odb
read_sdc /eco/new.sdc
read_spef /r/6_final.spef

# The repair command wants the flow's estimate of wire resistance and
# capacitance, though a change of cell size alone adds no wire.
source /OpenROAD-flow-scripts/flow/platforms/sky130hd/setRC.tcl

# Remember which library cell every instance uses now.
set block [ord::get_db_block]
foreach inst [$block getInsts] {
  set cell_before([$inst getName]) [[$inst getMaster] getName]
}

# Let the timer try stronger versions of the cells on the failing paths,
# and no other kind of change. It works on its own copy of the design.
# Nothing on disk changes.
repair_timing -setup -sequence sizeup -skip_pin_swap

# What the timer expects once the change is in the layout.
report_worst_slack -max -digits 4
report_tns -digits 4

# Every instance whose cell differs becomes one line of the change list.
set out [open /eco/changes.tcl w]
foreach inst [$block getInsts] {
  set name [$inst getName]
  set cell [[$inst getMaster] getName]
  if { $cell ne $cell_before($name) } {
    puts $out "replace_cell $name $cell"
  }
}
close $out
