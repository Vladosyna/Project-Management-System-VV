// MI-6 — a returned workbook is read as text: what OCS wrote comes back the same, dates never as a serial number.
import writeExcelFile from 'write-excel-file/node';
import { expect, it } from 'vitest';
import { workbookXlsx } from '../form-file.ts';
import { readWorkbook } from '../read-workbook.ts';

it('reads back the workbook OCS gave out', async () => {
  const store = { projectId: 'CLIENTA-ES-MAD-001', store: 'Store 01', city: 'Madrid' };
  const file = await workbookXlsx({
    client: 'CLIENTA',
    countryCode: 'ES',
    forms: [
      {
        name: 'Market Input v1',
        questions: ['Contact', 'Parking'],
        stores: [{ ...store, revision: 2, at: '2027-01-10T09:30:00.000Z', answers: ['Person 01', ''] }],
      },
    ],
  });
  expect(await readWorkbook(file)).toEqual([
    {
      name: '1 Market Input v1',
      rows: [
        ['Project ID', 'Store', 'City', 'Submission', 'Contact', 'Parking'],
        ['CLIENTA-ES-MAD-001', 'Store 01', 'Madrid', 'R2, 2027-01-10', 'Person 01', ''],
      ],
    },
  ]);
});

it('gives a date, a number and a tick box as text, and refuses what is not a workbook', async () => {
  const day = { value: new Date('2027-02-01T00:00:00Z'), type: Date, format: 'dd/mm/yyyy' };
  const file = await writeExcelFile([[day, { value: 3.5, type: Number }, { value: true, type: Boolean }]], {
    sheet: 'Any',
  }).toBuffer();
  expect(await readWorkbook(new Uint8Array(file))).toEqual([
    { name: 'Any', rows: [['2027-02-01', '3.5', 'Yes']] },
  ]);
  expect(await readWorkbook(new TextEncoder().encode('Project ID,Store'))).toBeUndefined();
});
