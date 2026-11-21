// Micro-Circuit specimen for Layer by Layer
// A 2-stage registered 4-bit arithmetic/logic pipeline (~20-35 SKY130 standard cells).
// Intentionally combines:
//   1. A deeper combinational carry-chain path (a_r + b_r + op_r -> sum_r, carry_r)
//      to exhibit clear setup-critical timing.
//   2. A short direct register-to-register path (valid_r -> valid_out)
//      to exhibit hold-sensitive timing on the same shared clock.
//   3. Multi-bit parallel buses routed across SKY130 metal layers
//      to produce real coupling capacitance in OpenRCX SPEF extraction.

module micro_pipe (
    input  wire       clk,
    input  wire       rst_n,
    input  wire       valid_in,
    input  wire       op,
    input  wire [3:0] a,
    input  wire [3:0] b,
    output reg        valid_out,
    output reg        carry_out,
    output reg  [3:0] result
);

    reg        valid_r;
    reg        op_r;
    reg  [3:0] a_r;
    reg  [3:0] b_r;

    // Stage 1: input capture registers
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            valid_r <= 1'b0;
            op_r    <= 1'b0;
            a_r     <= 4'd0;
            b_r     <= 4'd0;
        end else begin
            valid_r <= valid_in;
            op_r    <= op;
            a_r     <= a;
            b_r     <= b;
        end
    end

    // Combinational stage: 4-bit add vs bitwise mix with parity-like folding
    wire [4:0] sum_ext = {1'b0, a_r} + {1'b0, b_r} + {4'b0, op_r};
    wire [3:0] mix_val = (a_r ^ b_r) | ({3'b0, sum_ext[0]} << 2);
    wire [3:0] next_res = op_r ? sum_ext[3:0] : (sum_ext[3:0] ^ mix_val);
    wire       next_cry = sum_ext[4];

    // Stage 2: output registers
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            valid_out <= 1'b0;
            carry_out <= 1'b0;
            result    <= 4'd0;
        end else begin
            valid_out <= valid_r;
            carry_out <= next_cry;
            result    <= next_res;
        end
    end

endmodule
