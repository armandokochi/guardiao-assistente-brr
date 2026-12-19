import { describe, expect, it } from 'vitest';
import { blocoDocumento, totalBlocosDocumento, trechosDoBloco, validarTextoDocumento } from '@/lib/documentos';
describe('documento integral em blocos', () => {
  it('aceita os 51 milhões aprovados e recusa acima de 60 milhões', () => {
    expect(() => validarTextoDocumento('a'.repeat(51_463_310))).not.toThrow();
    expect(() => validarTextoDocumento('a'.repeat(60_000_001))).toThrow('60 milhões');
    expect(totalBlocosDocumento(51_463_310)).toBe(572);
  });
  it.each([1, 1800, 1900, 90000, 90001, 180001])('preserva cada caractere e as bordas em %i caracteres', tamanho => {
    const texto = "a".repeat(tamanho);
    let completo = '';
    for (let b = 0; b < totalBlocosDocumento(texto.length); b++) {
      const bloco = JSON.parse(JSON.stringify(blocoDocumento(texto, b))) as string;
      completo += bloco.slice(0, 90000);
      const trechos = trechosDoBloco(bloco, texto.length, b);
      expect(trechos.length).toBeLessThanOrEqual(50);
      expect(trechos.every(t => t.length <= 2000)).toBe(true);
      expect(trechos.join('')).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
    }
    expect(completo).toBe(texto);
  });
  it('não rompe caracteres Unicode nos trechos enviados à IA', () => {
    const texto = 'a'.repeat(1799) + '🙂' + 'b'.repeat(5000);
    const trechos = trechosDoBloco(texto, texto.length, 0);
    expect(trechos.join('')).toContain('🙂');
    expect(trechos.every(t => t.length <= 2000)).toBe(true);
    expect(trechos.join('')).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });
  it('recusa bloco ausente ou truncado', () => {
    expect(() => trechosDoBloco('x', 90001, 0)).toThrow('incompleto');
    expect(() => trechosDoBloco('', 10, 1)).toThrow('incompleto');
  });
});
