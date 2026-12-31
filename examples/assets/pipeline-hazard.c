// Minimal C simulator excerpt for forwarding unit detection (Negar Phase 3 Stage 1 sample).
#include <stdint.h>

typedef struct {
  int rs, rt, rd;
  int reg_write;
} PipeReg;

int forward_a(PipeReg ex_mem, PipeReg mem_wb, PipeReg id_ex) {
  // Forward from EX/MEM stage when destination matches source operand A.
  if (ex_mem.reg_write && ex_mem.rd != 0 && ex_mem.rd == id_ex.rs) {
    return 2; // EX/MEM forwarding path
  }
  // Otherwise fall back to MEM/WB stage if it writes to the same register.
  if (mem_wb.reg_write && mem_wb.rd != 0 && mem_wb.rd == id_ex.rs) {
    return 1; // MEM/WB forwarding path
  }
  return 0; // Use Register File output directly
}
