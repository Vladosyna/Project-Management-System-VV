// Vionvision Market Input template v1 (MI-1, D-37 decision 2): the market input file is the model, not the master.
// Part A: one store's information, sections A1–A7 as the file's groups 1–7 (group 8, the completion check, is computed
// by OCS from the required fields). Fields the file lacks are added (D-37 §1 "Field gaps"): contact phones, the store
// access contact, opening hours and installation hours, mall or landlord rules. No client name: a base template.
// Part B (technical readiness) adds only the fields Part A lacks (Vlad on #221: one form per store, each field once);
// Part C is the readiness checklist B1–B11, due at D−20, D−2 or before calibration (R31 reads the D−2 items).
// Created with forms.template.create (person only).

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
const POE_YES = { field: 'poe_available', equals: 'yes' };
/** Part C: a checklist item, required unless optional, with what the market must show. */
const check = (
  key: string,
  en: string,
  zh: string,
  due: NonNullable<More['dueOffset']>,
  gEn: string,
  gZh: string,
  req: 'r' | 'o' = 'r',
) => field(key, 'C', 'checklist_item', req, en, zh, { dueOffset: due, guidanceEn: gEn, guidanceZh: gZh });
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
    // B2 Technical prerequisites (date, static IP, ceiling and access are Part A's)
    field('poe_available', 'B2', 'yes_no_tbc', 'r', 'PoE available', '是否有 PoE 供电', {
      guidanceEn: 'Can the existing PoE power all planned Vionvision devices?',
      guidanceZh: '现有 PoE 能否为所有计划的 Vionvision 设备供电？',
    }),
    field('poe_switch_model', 'B2', 'text', 'c', 'PoE switch model', 'PoE 交换机型号', {
      condition: POE_YES,
      guidanceEn: 'Manufacturer and model number, where known.',
      guidanceZh: '如已知，请填写厂商和型号。',
    }),
    field('poe_switch_provider', 'B2', 'text', 'c', 'PoE switch provider', 'PoE 交换机供应商', {
      condition: POE_YES,
    }),
    field('power_solution', 'B2', 'enum', 'r', 'Power solution', '供电方案', {
      options: ['Existing PoE switch', 'New PoE switch', 'PoE injectors', 'To be confirmed'],
    }),
    field('bandwidth_mbps', 'B2', 'number', 'r', 'Available bandwidth (Mbps)', '可用带宽（Mbps）', {
      guidanceEn: 'As confirmed by the local IT.',
      guidanceZh: '以当地 IT 确认的为准。',
    }),
    field(
      'bandwidth_confirmed',
      'B2',
      'yes_no_tbc',
      'r',
      'Bandwidth requirement confirmed',
      '带宽要求已确认',
      {
        guidanceEn: 'IT confirms 2 Mbps during configuration and 0.5 Mbps during runtime.',
        guidanceZh: 'IT 确认配置时 2 Mbps、运行时 0.5 Mbps。',
      },
    ),
    field('free_ports', 'B2', 'number', 'r', 'Free Ethernet ports', '空闲网口数', {
      guidanceEn: 'After the POS, printer and other existing devices.',
      guidanceZh: '扣除收银、打印机等现有设备之后。',
    }),
    field('required_ports', 'B2', 'number', 'r', 'Required Ethernet ports', '所需网口数'),
    field('cable_category', 'B2', 'enum', 'r', 'Cable category', '网线类别', {
      options: ['Cat 5', 'Cat 5e', 'Cat 6', 'Cat 6A', 'Other', 'To be confirmed'],
    }),
    field('additional_switch', 'B2', 'yes_no_tbc', 'o', 'Additional switch required', '是否需要额外交换机', {
      answeredBy: 'vionvision',
      guidanceEn: 'Vionvision assesses this and requests a switch if needed; the market leaves it blank.',
      guidanceZh: '由 Vionvision 评估，如需要会申请交换机；市场无需填写。',
    }),
    // B3 Comments from Vionvision (attachments and the window are Part A's)
    field('vionvision_comments', 'B3', 'text', 'o', 'Comments from Vionvision', 'Vionvision 备注', {
      answeredBy: 'vionvision',
    }),
    // C Readiness checklist — at least 20 days before installation
    check(
      'c_installation_date',
      'Installation date',
      '安装日期',
      'd_minus_20',
      'Date and time window agreed with the store, in local time.',
      '与门店确认的日期和时间段（当地时间）。',
    ),
    check(
      'c_permits',
      'Permits',
      '许可',
      'd_minus_20',
      'Mall or landlord permits arranged; installer team details shared with the store contact in advance.',
      '已办好商场或业主许可；已提前把安装团队信息发给门店联系人。',
    ),
    // Final check — 2 working days before installation (R31: photo or written evidence)
    check(
      'c_store_access',
      'Store access',
      '进店安排',
      'd_minus_2',
      'Name and phone of the person who opens the store and handles the alarm.',
      '负责开门和处理警报的人的姓名和电话。',
    ),
    check(
      'c_cables_ready',
      'Cables ready (option 2)',
      '网线已就绪（方案 2）',
      'd_minus_2',
      'One cable from each sensor point to the switch, labelled at both ends and tested; photos.',
      '每个传感器点位到交换机各一根网线，两端贴标签并测试；附照片。',
      'o',
    ),
    check(
      'c_network_switch',
      'Network switch',
      '网络交换机',
      'd_minus_2',
      'Enough free ports for all sensors, on standard settings without speed limits.',
      '空闲端口足够所有传感器使用，标准设置，无限速。',
    ),
    check(
      'c_static_ips',
      'Fixed network addresses',
      '固定网络地址',
      'd_minus_2',
      'One static IP per sensor from the market IT, with the usual settings.',
      '市场 IT 为每个传感器提供一个固定 IP（常规设置）。',
    ),
    check(
      'c_internet',
      'Internet access',
      '互联网连接',
      'd_minus_2',
      'The switch is on the internet by cable (no Wi-Fi or mobile data); the Vionvision platform is allowed.',
      '交换机通过网线连接互联网（不用 Wi-Fi 或移动数据），并允许访问 Vionvision 平台。',
    ),
    check(
      'c_it_contact',
      'IT contact on the day',
      '安装当天的 IT 联系人',
      'd_minus_2',
      'Someone from IT can be reached during the installation, on site or by phone.',
      '安装期间可以联系到 IT 人员（现场或电话）。',
    ),
    check(
      'c_equipment',
      'Equipment in the store',
      '设备已到店',
      'd_minus_2',
      'Photos of the devices when the parcel arrived, and where they are kept.',
      '包裹到达时的设备照片，以及设备存放位置。',
    ),
    check(
      'c_ladder',
      'Ladder',
      '梯子',
      'd_minus_2',
      'Ladder or lift on site, as agreed during the installation planning.',
      '按安装计划约定，现场备有梯子或升降设备。',
    ),
    // Before calibration
    check(
      'c_dpia',
      'DPIA',
      'DPIA',
      'before_calibration',
      'DPIA confirmed in writing. Without it, sensors may be installed but not calibrated.',
      'DPIA 已书面确认。没有确认时可以安装传感器，但不能校准。',
    ),
  ],
};
