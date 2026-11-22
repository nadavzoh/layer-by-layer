# Write the two views of a finished block that the level above works with:
# an abstract of its layout and a model of its timing.
#
# Run inside the OpenROAD flow image with these directories mounted:
#   /pdk  the Liberty libraries
#   /r    the results of the flow for one design
#   /out  where block.lef and block.lib are written

read_liberty /pdk/sky130_fd_sc_hd__tt_025C_1v80.lib
read_db /r/6_final.odb
read_sdc /r/6_final.sdc
read_spef /r/6_final.spef

# The abstract: the outline, every pin with its metal shape, and what is
# blocked. With this option each layer the block uses is blocked as a whole.
# Without it, the file lists every wire of the block as an obstruction.
write_abstract_lef -bloat_occupied_layers /out/block.lef
write_abstract_lef /out/block_detailed.lef

# The timing model: for every pin, what the block needs or delivers relative
# to its clock pin, and nothing about the paths that stay inside.
write_timing_model /out/block.lib
