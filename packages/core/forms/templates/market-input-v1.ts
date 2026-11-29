// Vionvision Market Input template v1 (MI-1, D-37 decision 2): the market input file is the model, not the master.
// Part A: one store's information, sections A1–A7 as the file's groups 1–7 (group 8, the completion check, is computed
// by OCS from the required fields). Fields the file lacks are added (D-37 §1 "Field gaps"): contact phones, the store
// access contact, opening hours and installation hours, mall or landlord rules. No client name: a base template.
// Parts B (technical readiness) and C (readiness checklist) follow. Created with forms.template.create (person only).

type Type = 'text' | 'email' | 'date' | 'date_window' | 'number' | 'enum' | 'yes_no_tbc' | 'attachment_slot';
interface More {
  options?: string[];
  condition?: { field: string; equals: string };
  guidanceEn?: string;
  guidanceZh?: string;
  dueOffset?: 'd_minus_20' | 'd_minus_2' | 'before_calibration';
}
/** r = required, o = optional, c = conditional (then `more.condition`). The market answers unless said otherwise. */
const field = (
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
const ATTACHED = {
  guidanceEn: 'Upload the file, or say when it follows.',
  guidanceZh: '上传文件，或说明何时补交。',
};

export const marketInputV1 = {
  name: 'Vionvision Market Input',
  version: 1,
  fields: [
    // A1 Market and location
    field('store_id', 'A1', 'text', 'r', 'Store ID', '门店编号', {
      guidanceEn: 'Store ID and store name identify the location uniquely.',
      guidanceZh: '门店编号和门店名称须唯一标识该门店。',
    }),
    field('country', 'A1', 'text', 'r', 'Country', '国家'),
    field('city', 'A1', 'text', 'r', 'City', '城市'),
    field('street', 'A1', 'text', 'r', 'Street name and number', '街道及门牌号'),
    field('zip', 'A1', 'text', 'r', 'ZIP code', '邮编'),
    // A2 Deployment profile
    field('store_type', 'A2', 'enum', 'r', 'Store type', '门店类型', {
      options: ['Boutique', 'Island', 'Other'],
    }),
    field('store_size', 'A2', 'enum', 'r', 'Store size', '门店规模', {
      options: ['Small', 'Medium', 'Large', 'Flagship'],
    }),
    field('store_name', 'A2', 'text', 'r', 'Store name', '门店名称'),
    field('classification', 'A2', 'enum', 'o', 'Additional classification', '其他分类', {
      options: ['New opening', 'Existing store', 'Refurbishment', 'Relocation'],
    }),
    // A3 Contacts and target dates (phones added, D-37)
    field(
      'market_contact_name',
      'A3',
      'text',
      'r',
      'Market key contact — full name',
      '市场主要联系人 — 姓名',
    ),
    field('market_contact_email', 'A3', 'email', 'r', 'Market key contact — e-mail', '市场主要联系人 — 邮箱'),
    field(
      'market_contact_phone',
      'A3',
      'text',
      'o',
      'Market key contact — mobile (WhatsApp?)',
      '市场主要联系人 — 手机（是否 WhatsApp）',
    ),
    field(
      'onsite_contact_name',
      'A3',
      'text',
      'r',
      'Store on-site contact — full name',
      '门店现场联系人 — 姓名',
    ),
    field(
      'onsite_contact_email',
      'A3',
      'email',
      'r',
      'Store on-site contact — e-mail',
      '门店现场联系人 — 邮箱',
    ),
    field(
      'onsite_contact_phone',
      'A3',
      'text',
      'r',
      'Store on-site contact — mobile (WhatsApp?)',
      '门店现场联系人 — 手机（是否 WhatsApp）',
    ),
    field(
      'finance_contact_name',
      'A3',
      'text',
      'r',
      'Key financial contact — full name',
      '财务联系人 — 姓名',
    ),
    field('finance_contact_email', 'A3', 'email', 'r', 'Key financial contact — e-mail', '财务联系人 — 邮箱'),
    field('finance_contact_phone', 'A3', 'text', 'o', 'Key financial contact — mobile', '财务联系人 — 手机'),
    field('expected_date', 'A3', 'date', 'r', 'Expected opening / installation date', '预计开业 / 安装日期', {
      guidanceEn: 'If the store is already open, give the expected installation date.',
      guidanceZh: '如门店已开业，请填写预计安装日期。',
    }),
    // A4 Technical prerequisites
    field('static_ip', 'A4', 'enum', 'r', 'Static IP availability', '固定 IP 可用性', {
      options: ['Confirmed', 'To be confirmed', 'Not available / alternative required'],
      guidanceEn: 'One static IP address per Vionvision device is strongly recommended.',
      guidanceZh: '强烈建议每台 Vionvision 设备配一个固定 IP。',
    }),
    field('network_contact_name', 'A4', 'text', 'o', 'Network contact — full name', '网络联系人 — 姓名'),
    field(
      'network_contact_email',
      'A4',
      'text',
      'o',
      'Network contact — e-mail and role',
      '网络联系人 — 邮箱及职位',
    ),
    field(
      'network_contact_phone',
      'A4',
      'text',
      'r',
      'Network / IT contact — mobile',
      '网络 / IT 联系人 — 手机',
    ),
    field('ceiling_constraints', 'A4', 'text', 'o', 'Ceiling / cabling constraints', '天花板 / 布线限制'),
    field('access_requirements', 'A4', 'text', 'o', 'Access requirements', '进场要求', {
      guidanceEn: 'Permits or documents the installers need. Entered once per store.',
      guidanceZh: '安装人员所需的许可或文件。每个门店只填一次。',
    }),
    // A5 Additional context
    field(
      'local_assumptions',
      'A5',
      'text',
      'o',
      'Local assumptions, open questions or support needed',
      '本地假设、待解决问题或所需支持',
      {
        guidanceEn: 'Do not include passwords or other credentials.',
        guidanceZh: '请勿填写密码或其他凭据。',
      },
    ),
    // A6 Store layout and attachments
    field(
      'floor_plan',
      'A6',
      'attachment_slot',
      'r',
      'Store layout / floor plan',
      '门店布局 / 平面图',
      ATTACHED,
    ),
    field(
      'ceiling_plan',
      'A6',
      'attachment_slot',
      'r',
      'Ceiling plan / technical drawing',
      '天花板图 / 技术图纸',
      ATTACHED,
    ),
    field('photos', 'A6', 'attachment_slot', 'r', 'Photos of relevant areas', '相关区域照片', ATTACHED),
    field(
      'network_info',
      'A6',
      'attachment_slot',
      'r',
      'Network / IT information',
      '网络 / IT 信息',
      ATTACHED,
    ),
    field('other_material', 'A6', 'attachment_slot', 'o', 'Other supporting material', '其他支持材料'),
    field('attachment_notes', 'A6', 'text', 'o', 'Attachment notes / file names', '附件说明 / 文件名'),
    // A7 Coordination; store access contact, hours and mall rules added (D-37)
    field('install_window', 'A7', 'date_window', 'o', 'Preferred installation window', '首选安装时间段', {
      guidanceEn: 'Suitable dates and times in local time, and any blackout dates.',
      guidanceZh: '合适的日期和时间（当地时间）及任何不可安装的日期。',
    }),
    field('access_contact_name', 'A7', 'text', 'r', 'Store access contact — full name', '开店联系人 — 姓名', {
      dueOffset: 'd_minus_2',
      guidanceEn: 'The person who opens the store and handles the alarm on the installation day.',
      guidanceZh: '安装当天负责开门和处理警报的人。',
    }),
    field('access_contact_phone', 'A7', 'text', 'r', 'Store access contact — mobile', '开店联系人 — 手机', {
      dueOffset: 'd_minus_2',
    }),
    field(
      'access_contact_language',
      'A7',
      'text',
      'o',
      'Store access contact — language',
      '开店联系人 — 语言',
    ),
    field(
      'opening_hours',
      'A7',
      'text',
      'r',
      'Store opening hours (Mon–Sun, local time)',
      '门店营业时间（周一至周日，当地时间）',
    ),
    field('install_allowed', 'A7', 'enum', 'r', 'Installation allowed', '允许安装的时间', {
      options: ['Outside opening hours only', 'During opening hours', 'Night window'],
    }),
    field(
      'night_window',
      'A7',
      'text',
      'c',
      'Night window (from–to, local time)',
      '夜间时段（起止，当地时间）',
      {
        condition: { field: 'install_allowed', equals: 'Night window' },
      },
    ),
    field('in_mall', 'A7', 'yes_no_tbc', 'r', 'Store is in a mall', '门店位于商场内'),
    field(
      'mall_lead_days',
      'A7',
      'number',
      'c',
      'Mall or landlord registration lead time (days)',
      '商场 / 业主登记提前天数',
      {
        condition: { field: 'in_mall', equals: 'yes' },
      },
    ),
    field(
      'landlord_contact',
      'A7',
      'text',
      'c',
      'Landlord contact (name, e-mail, phone)',
      '业主联系人（姓名、邮箱、电话）',
      {
        condition: { field: 'in_mall', equals: 'yes' },
      },
    ),
    field('owner_contact', 'A7', 'text', 'o', 'Owner / contact for this store', '本门店负责人 / 联系人'),
    field('market_comments', 'A7', 'text', 'o', 'Comments from the market', '市场备注'),
  ],
};
