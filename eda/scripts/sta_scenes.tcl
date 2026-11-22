# Time one finished layout at three corners.
#
# Run inside the flow's container, where
#   /pdk  holds the three Liberty libraries of the SKY130 high-density cells
#   /r    holds the results of the flow for one design
#
# The design has one mode, called func here. One mode times three corners
# gives three scenes. Any report command that follows can name its scenes.

set lib_ss /pdk/sky130_fd_sc_hd__ss_100C_1v60.lib
set lib_tt /pdk/sky130_fd_sc_hd__tt_025C_1v80.lib
set lib_ff /pdk/sky130_fd_sc_hd__ff_n40C_1v95.lib

# The same cells, characterized three times.
read_liberty $lib_ss
read_liberty $lib_tt
read_liberty $lib_ff

# The finished layout and its constraints.
read_db /r/6_final.odb
read_sdc -mode func /r/6_final.sdc

# The extracted wires. This flow extracts one set of parasitics, so every scene
# reads the same file. Each scene gets its own copy: with one shared copy the
# answers depended on which scene was defined first.
read_spef -name wires_ss /r/6_final.spef
read_spef -name wires_tt /r/6_final.spef
read_spef -name wires_ff /r/6_final.spef

# A scene is one mode, one cell library and one set of wire parasitics.
define_scene func_ss_100C_1v60 -mode func -liberty $lib_ss -spef wires_ss
define_scene func_tt_025C_1v80 -mode func -liberty $lib_tt -spef wires_tt
define_scene func_ff_n40C_1v95 -mode func -liberty $lib_ff -spef wires_ff
