import { expect, it } from 'vitest';
import { fieldsOf } from '../fields.ts';

it('names every field; values only of a calibration field, and never a name or a serial number', () => {
  const rows = [
    { plazaName: 'Mall A', isCalibrated: 1, calibrationTime: '2026-12-15 10:00', list: [{ no: 'SN-1' }] },
    { plazaName: 'Mall B', isCalibrated: 0, calibrationTime: null, calibrator: 'Person 01' },
  ];
  const { names, calibration } = fieldsOf(rows);
  expect(names).toEqual(['calibrationTime', 'calibrator', 'isCalibrated', 'list[].no', 'plazaName']);
  expect(calibration).toEqual([
    'calibrationTime: date 2026-12 ×1, null ×1',
    'calibrator: text ×1',
    'isCalibrated: 1 ×1, 0 ×1',
  ]);
});
