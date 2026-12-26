// Site Information Card of a large site: CIP-L §3, sections A–H and its attachments (SOP-DEL-04 §3 steps 1–4), and, as
// section C, the readiness points of CIP-L §4 before installation (SOP-DEL-04 §3 steps 6–7) and before the accuracy
// verification. Those before acceptance are the Acceptance Certificate. No client name: a base template.
import { ATTACHED, check, field } from './field.ts';

/** Where a document of the client already answers the question, the client's own document wins (SOP-DEL-04 §4). */
const OWN_DOCUMENT = {
  guidanceEn: 'If your own document answers this, attach it and write "see attachment".',
  guidanceZh: '如贵方已有文件说明，请上传该文件并填写“见附件”。',
};
const BUSINESS_CONTACT = {
  guidanceEn:
    'Name and title, work e-mail and phone, and whether they can approve. Business contact details only.',
  guidanceZh: '姓名和职务、工作邮箱和电话，以及是否有审批权。仅填写工作联系方式。',
};
const NO_PASSWORD = {
  guidanceEn: 'Never write a password here: credentials go directly to your Vionvision PM.',
  guidanceZh: '请勿在此填写密码：登录信息请直接交给 Vionvision 项目经理。',
};
const contact = (key: string, req: 'r' | 'o', en: string, zh: string) =>
  field(key, 'A21', 'text', req, en, zh, BUSINESS_CONTACT);
const text = (key: string, section: string, req: 'r' | 'o', en: string, zh: string, more = {}) =>
  field(key, section, 'text', req, en, zh, more);
const ready = (key: string, en: string, zh: string, gEn: string, gZh: string) =>
  check(key, en, zh, 'd_minus_2', gEn, gZh);
/** Not due before the installation, so it never holds the go/no-go back. */
const verify = (key: string, en: string, zh: string) =>
  field(key, 'C', 'checklist_item', 'o', en, zh, {
    guidanceEn: 'Before the accuracy verification.',
    guidanceZh: '在准确率验证之前。',
  });

export const siteCardL = {
  name: 'Site Information Card (CIP-L)',
  version: 1,
  fields: [
    // A Site and stakeholders
    text('store_name', 'A21', 'r', 'Site name', '场地名称'),
    text('street', 'A21', 'r', 'Address', '地址'),
    text('opening_hours', 'A21', 'r', 'Opening hours', '营业时间'),
    text('floors_areas', 'A21', 'r', 'Floors / areas', '楼层／区域'),
    field('store_count', 'A21', 'number', 'r', 'Number of stores', '门店数量'),
    contact('decision_maker', 'r', 'Decision maker', '决策人'),
    contact('project_owner', 'r', 'Project owner', '项目负责人'),
    contact('daily_contact', 'r', 'Day-to-day contact', '日常联系人'),
    contact('it_contact', 'r', 'IT / network owner', 'IT／网络负责人'),
    contact('facility_manager', 'r', 'Facility manager', '设施经理'),
    contact('security_contact', 'r', 'Security', '安保'),
    contact('landlord_contact', 'o', 'Landlord / mall management', '业主／商场管理方'),
    contact('counting_vendor', 'o', 'Existing counting vendor', '现有客流统计供应商'),
    // B Scope and requirements
    text('kpis', 'A22', 'r', 'KPIs and functions required', '所需指标和功能', OWN_DOCUMENT),
    text(
      'reporting',
      'A22',
      'r',
      'Reporting: who sees what, how often',
      '报表：谁查看什么、频率',
      OWN_DOCUMENT,
    ),
    text('user_accounts', 'A22', 'r', 'User accounts per site and role', '按场地和角色的用户账号'),
    text('integration', 'A22', 'r', 'Data or API integration', '数据或 API 对接', {
      guidanceEn: 'Target system, format, frequency. Write "none" if there is none.',
      guidanceZh: '目标系统、格式、频率。如无请填写“无”。',
    }),
    text(
      'accuracy_threshold',
      'A22',
      'r',
      'Accuracy threshold and how you verify it',
      '准确率标准及验证方式',
      {
        guidanceEn: 'Manual count, video or sample.',
        guidanceZh: '人工计数、视频或抽样。',
      },
    ),
    text('done_means', 'A22', 'r', 'What "done" means for you', '贵方认为的“完成”标准'),
    // C Site and drawings
    text('entrances', 'A23', 'r', 'Entrances to be counted', '需统计的入口', {
      guidanceEn: 'Mall entrances and store entrances.',
      guidanceZh: '商场入口和门店入口。',
    }),
    text('ceiling_constraints', 'A23', 'r', 'Ceiling heights and types', '天花板高度和类型', {
      guidanceEn: 'Also lighting structures at the entrances.',
      guidanceZh: '并说明入口处的灯具结构。',
    }),
    text('special_layouts', 'A23', 'o', 'Special layouts', '特殊布局', {
      guidanceEn: 'Open frontages, external seating, kiosks.',
      guidanceZh: '开放式门面、外摆座位、岛柜。',
    }),
    text('existing_system', 'A23', 'r', 'Existing counting system', '现有客流统计系统', {
      guidanceEn: 'Keep or replace, and who owns it. Write "none" if there is none.',
      guidanceZh: '保留或更换，以及归谁所有。如无请填写“无”。',
    }),
    text(
      'stores_not_open',
      'A23',
      'o',
      'Stores not yet open, with expected dates',
      '尚未开业的门店及预计日期',
    ),
    // D Network
    text('network_owner', 'A24', 'r', 'Network owner', '网络归属', {
      guidanceEn: 'In-house IT or a third party (name).',
      guidanceZh: '内部 IT 或第三方（名称）。',
    }),
    text(
      'switch_access',
      'A24',
      'r',
      'Switch access: who grants it, lead time',
      '交换机访问：由谁授权、所需时间',
      NO_PASSWORD,
    ),
    text('addressing', 'A24', 'r', 'Addressing', '地址分配', {
      guidanceEn: 'VLAN, DHCP or static, and how a MAC address is registered.',
      guidanceZh: 'VLAN、DHCP 或静态，以及 MAC 地址登记流程。',
    }),
    text('poe_racks', 'A24', 'r', 'PoE per rack, and where the racks are', '各机柜的 PoE 情况及机柜位置'),
    text('firewall', 'A24', 'r', 'Internet and firewall', '互联网和防火墙', {
      guidanceEn: 'Outbound access to the Vionvision EU cloud platform. Your PM sends the port list.',
      guidanceZh: '对 Vionvision 欧洲云平台的出站访问。端口清单由项目经理提供。',
    }),
    text('wifi_option', 'A24', 'o', 'Wi-Fi where cabling is not possible', '无法布线处的 Wi-Fi 方案', {
      guidanceEn: 'Is a dedicated SSID or VLAN allowed?',
      guidanceZh: '是否允许使用专用 SSID 或 VLAN？',
    }),
    // E Power and cabling
    text(
      'power_solution',
      'A25',
      'r',
      'Power at the entrances, or who installs outlets',
      '入口处供电，或由谁安装插座',
    ),
    text('cabling_by', 'A25', 'r', 'New cabling: who does it', '新增布线：由谁负责', {
      guidanceEn: 'You, your contractor or Vionvision.',
      guidanceZh: '贵方、贵方承包商或 Vionvision。',
    }),
    text(
      'cable_routes',
      'A25',
      'r',
      'Cable routes, trays, work-at-height equipment',
      '线缆路由、桥架及高空作业设备',
    ),
    // F Access and working rules
    text(
      'install_window',
      'A26',
      'r',
      'Working hours allowed, blackout periods',
      '允许施工时间及禁止施工时段',
    ),
    text(
      'access_approval',
      'A26',
      'r',
      'Access approval: approver and lead time',
      '进场审批：审批人和所需时间',
    ),
    text('contractor_documents', 'A26', 'r', 'Contractor documents', '承包商文件', {
      guidanceEn: 'Insurance, induction, qualifications.',
      guidanceZh: '保险、入场培训、资质。',
    }),
    text('visit_notice', 'A26', 'r', 'Who must be told before every visit', '每次到访前须通知的人员'),
    // G Security and privacy
    text('dpa_status', 'A27', 'r', 'DPA / PIA status', 'DPA／PIA 状态'),
    text(
      'security_standard',
      'A27',
      'o',
      'Security questionnaire or standard to follow',
      '须遵循的安全问卷或标准',
    ),
    field(
      'works_council',
      'A27',
      'yes_no_tbc',
      'r',
      'Works council consultation needed',
      '是否需征询员工代表机构',
    ),
    text('visitor_signage', 'A27', 'r', 'Signage or notice for visitors', '面向访客的标识或告示'),
    // H Delivery and storage
    text('delivery_address', 'A28', 'r', 'Receiving person and delivery address', '收货人和收货地址'),
    text('storage', 'A28', 'r', 'Secure storage on site for devices', '现场设备安全存放处'),
    // Attachments
    field(
      'floor_plan',
      'A29',
      'attachment_slot',
      'r',
      'Floor plans (DWG and PDF) and store list',
      '平面图（DWG 和 PDF）及门店清单',
      ATTACHED,
    ),
    field(
      'requirements_file',
      'A29',
      'attachment_slot',
      'o',
      'Your KPI or requirements document',
      '贵方的指标或需求文件',
      ATTACHED,
    ),
    field('photos', 'A29', 'attachment_slot', 'r', 'Photos', '照片', {
      guidanceEn: 'Entrances, ceilings, racks and switches, power and network outlets.',
      guidanceZh: '入口、天花板、机柜和交换机、电源插座和网络接口。',
    }),
    field(
      'network_info',
      'A29',
      'attachment_slot',
      'o',
      'Network diagram or IT requirements',
      '网络拓扑图或 IT 要求',
      ATTACHED,
    ),
    field(
      'cctv_layout',
      'A29',
      'attachment_slot',
      'o',
      'CCTV layout (CBox sites only)',
      'CCTV 布局图（仅 CBox 场地）',
      ATTACHED,
    ),
    // §4 Readiness
    ready(
      'c_design',
      'Design approved',
      '设计已批准',
      'The design and the network plan are approved.',
      '设计方案和网络方案已批准。',
    ),
    ready(
      'c_network_switch',
      'Network changes done',
      '网络变更已完成',
      'VLAN, PoE, firewall and switch access.',
      'VLAN、PoE、防火墙和交换机访问。',
    ),
    ready('c_power', 'Power', '供电', 'Power at the entrances where agreed.', '约定的入口处已有电源。'),
    ready('c_permits', 'Permits and contractor documents', '许可和承包商文件', 'Approved.', '已批准。'),
    ready('c_storage', 'Storage', '存放处', 'Storage for the devices is available.', '已有设备存放处。'),
    ready(
      'c_window',
      'Working windows',
      '施工时段',
      'The working windows are confirmed.',
      '施工时段已确认。',
    ),
    verify('c_accuracy_method', 'Method, sample and witnesses agreed', '方法、样本和见证人已商定'),
    verify('c_recording', 'Recording permission, if video is used', '如使用视频，已取得录像许可'),
    verify('c_client_login', 'Client users can log in', '客户用户可以登录'),
  ],
};
