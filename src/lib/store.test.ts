import { describe, expect, it } from "vitest";
import { DISTRIBUIDORAS_INICIAIS, validarDistribuidora } from "./store";

describe("cadastro de distribuidoras", () => {
  it("começa com as 9 distribuidoras", () => expect(DISTRIBUIDORAS_INICIAIS).toHaveLength(9));
  it("recusa código não numérico", () => expect(validarDistribuidora("12a", "X", "Y", [])).not.toBeNull());
  it("recusa código repetido", () => expect(validarDistribuidora("20", "X", "Y", DISTRIBUIDORAS_INICIAIS)).not.toBeNull());
  it("permite manter o código ao editar", () => expect(validarDistribuidora("20", "X", "Y", DISTRIBUIDORAS_INICIAIS, "d20")).toBeNull());
  it("aceita código novo", () => expect(validarDistribuidora("300", "X", "Y", DISTRIBUIDORAS_INICIAIS)).toBeNull());
});
