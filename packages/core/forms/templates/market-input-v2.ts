// Vionvision Market Input template v2 (Vlad 19 Dec): v1 plus the ceiling height in metres as a number (A4), so an AI
// loading a knowledge base or a person no longer puts it in free text. Stores already on v1 keep v1 (open-request: one
// active request per store and template name); their ceiling height stays in `ceiling_constraints`.
import { marketInputV1 } from './market-input-v1.ts';

const ceilingHeight = {
  key: 'ceiling_height_m',
  section: 'A4',
  type: 'number' as const,
  requirement: 'optional' as const,
  answeredBy: 'market' as 'market' | 'vionvision',
  labelEn: 'Ceiling height (m)',
  labelZh: '天花板高度（米）',
  guidanceEn: 'Height where the sensors will hang, in metres, e.g. 4.2.',
  guidanceZh: '传感器安装处的高度，单位米，例如 4.2。',
};

const at = marketInputV1.fields.findIndex((f) => f.key === 'ceiling_constraints');

export const marketInputV2 = {
  name: marketInputV1.name,
  version: 2,
  fields: [...marketInputV1.fields.slice(0, at), ceilingHeight, ...marketInputV1.fields.slice(at)],
};
