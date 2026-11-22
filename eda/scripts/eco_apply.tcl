# Apply a change list to a routed layout, then bring the layout back to a
# finished state: legal placement, complete routing, filler cells, extracted wires.
#
# Run inside the OpenROAD flow image with these directories mounted:
#   /pdk  the Liberty libraries and the extraction rules
#   /r    the results of the flow for one design
#   /eco  the files of this change: changes.tcl and new.sdc go in,
#         the repaired layout comes out under the names the flow uses

read_liberty /pdk/sky130_fd_sc_hd__tt_025C_1v80.lib
read_db /r/5_2_route.odb

# The router's settings, as the flow set them for this process.
set_global_routing_layer_adjustment met1-met5 0.2
set_routing_layers -signal met1-met5 -clock met3-met5

# 1. From here on, the global router notes every net whose pins move.
global_route -start_incremental

# 2. The change itself.
source /eco/changes.tcl

# 3. Legalize. A stronger cell is wider: it and its neighbours shift along
#    the row until nothing overlaps. Cells that have room stay where they are.
detailed_placement
check_placement

# 4. Reroute. New corridors for the noted nets, then new wires. Nets the
#    router has no need to disturb keep the wires they have.
global_route -end_incremental -verbose
detailed_route

# 5. The check for charge collected during manufacturing, on the new wires.
check_antennas

# 6. Fill the gaps in the rows again and connect the fillers to power.
filler_placement {sky130_fd_sc_hd__fill_1 sky130_fd_sc_hd__fill_2 sky130_fd_sc_hd__fill_4 sky130_fd_sc_hd__fill_8}
global_connect

# 7. Write the repaired layout and its netlist.
write_db /eco/6_final.odb
write_def /eco/6_final.def
write_verilog -remove_cells {sky130_fd_sc_hd__fill_1 sky130_fd_sc_hd__fill_2 sky130_fd_sc_hd__fill_4 sky130_fd_sc_hd__fill_8 sky130_fd_sc_hd__tapvpwrvgnd_1} /eco/6_final.v
file copy -force /eco/new.sdc /eco/6_final.sdc

# 8. Extract the wires again. Every timing number from before the change
#    described wires that no longer exist.
define_process_corner -ext_model_index 0 X
set_extraction_rules_file /pdk/rcx_patterns.rules
extract_parasitics
write_spef /eco/6_final.spef
