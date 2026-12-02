import { describe, expect, it } from 'vitest';
import {
  construirCsvExcelChile,
  escaparCeldaCsv,
} from '../src/shared/utils/exportar-pme-csv';

describe('exportar-pme-csv (Excel Chile UTF-8 BOM + OWASP Formula Injection)', () => {
  it('escapa comas, punto y coma y comillas dobles correctamente', () => {
    expect(escaparCeldaCsv('Gestión, Convivencia')).toBe('"Gestión, Convivencia"');
    expect(escaparCeldaCsv('A;B')).toBe('"A;B"');
    expect(escaparCeldaCsv('Plan "Integral" 2026')).toBe('"Plan ""Integral"" 2026"');
    expect(escaparCeldaCsv(null)).toBe('');
  });

  it('neutraliza prefijos peligrosos de inyección de fórmulas Excel (=, +, -, @)', () => {
    expect(escaparCeldaCsv('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(escaparCeldaCsv('+SUM(A1:A5)')).toBe("'+SUM(A1:A5)");
    expect(escaparCeldaCsv('-13')).toBe("'-13");
    expect(escaparCeldaCsv('@HYPERLINK("http://evil")')).toBe('"\'@HYPERLINK(""http://evil"")"');
  });

  it('construye CSV con BOM UTF-8, separador punto y coma y saltos CRLF', () => {
    const csv = construirCsvExcelChile(
      ['RBD', 'Establecimiento', 'Brecha'],
      [['8421-3', 'Liceo Bicentenario, Cordillera', -13]]
    );

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('RBD;Establecimiento;Brecha');
    expect(lines[1]).toBe("8421-3;\"Liceo Bicentenario, Cordillera\";'-13");
  });
});
