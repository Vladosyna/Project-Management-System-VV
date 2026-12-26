// The shape of a shipped template's questions, shared by the Market Input template and the Site Information Cards.
type Type =
  | 'text'
  | 'email'
  | 'date'
  | 'date_window'
  | 'number'
  | 'enum'
  | 'yes_no_tbc'
  | 'attachment_slot'
  | 'checklist_item';
interface More {
  answeredBy?: 'market' | 'vionvision';
  options?: string[];
  condition?: { field: string; equals: string };
  guidanceEn?: string;
  guidanceZh?: string;
  dueOffset?: 'd_minus_20' | 'd_minus_2' | 'before_calibration';
}
/** r = required, o = optional, c = conditional (then `more.condition`). The market answers unless said otherwise. */
export const field = (
  key: string,
  section: string,
  type: Type,
  req: 'r' | 'o' | 'c',
  en: string,
  zh: string,
  more: More = {},
) => ({
  key,
  section,
  type,
  requirement: ({ r: 'required', o: 'optional', c: 'conditional' } as const)[req],
  answeredBy: 'market' as 'market' | 'vionvision',
  labelEn: en,
  labelZh: zh,
  ...more,
});
/** Section C: a checklist item, required unless optional, with what the market must show. */
export const check = (
  key: string,
  en: string,
  zh: string,
  due: NonNullable<More['dueOffset']>,
  gEn: string,
  gZh: string,
  req: 'r' | 'o' = 'r',
) => field(key, 'C', 'checklist_item', req, en, zh, { dueOffset: due, guidanceEn: gEn, guidanceZh: gZh });
export const ATTACHED = {
  guidanceEn: 'Upload the file, or say when it follows.',
  guidanceZh: '上传文件，或说明何时补交。',
};
