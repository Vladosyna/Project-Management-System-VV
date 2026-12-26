// Site Information Card of a standard site: CIP-S §3 (SOP-DEL-04 §3 steps 1–4) and, as section C, the readiness items of
// CIP-S §2 a client confirms before an installer is sent (SOP-DEL-04 §3 steps 6–7). Questions the Market Input template
// also asks keep its key, so the installer's page and R43 read them the same way. A client with its own Market Input
// uses that one form instead (D-37). No client name: a base template.
import { ATTACHED, check, field } from './field.ts';

const BUSINESS_CONTACT = {
  guidanceEn: 'Name, work e-mail and phone, and when they can be reached. Business contact details only.',
  guidanceZh: '姓名、工作邮箱和电话，以及可联系的时间。仅填写工作联系方式。',
};
const contact = (key: string, req: 'r' | 'o', en: string, zh: string) =>
  field(key, 'A12', 'text', req, en, zh, BUSINESS_CONTACT);
const ready = (key: string, en: string, zh: string, gEn: string, gZh: string, req: 'r' | 'o' = 'r') =>
  check(key, en, zh, 'd_minus_2', gEn, gZh, req);

export const siteCardS = {
  name: 'Site Information Card (CIP-S)',
  version: 1,
  fields: [
    // 3.1 Store
    field('store_name', 'A11', 'text', 'r', 'Store name', '门店名称'),
    field('store_id', 'A11', 'text', 'r', 'Store code', '门店编号'),
    field('street', 'A11', 'text', 'r', 'Address', '地址'),
    field('store_area_m2', 'A11', 'number', 'r', 'Store area (m²)', '门店面积（平方米）'),
    field('opening_hours', 'A11', 'text', 'r', 'Business hours', '营业时间'),
    field('opening_date', 'A11', 'date', 'o', 'Opening date (new stores)', '开业日期（新店）'),
    field('features', 'A11', 'enum', 'r', 'Features needed', '所需功能', {
      options: ['Footfall', 'Heatmap / zones', 'Footfall and heatmap / zones', 'Other'],
    }),
    // 3.2 Contacts
    contact('store_manager', 'r', 'Store manager', '店长'),
    contact('it_contact', 'r', 'IT / network contact', 'IT／网络联系人'),
    contact('receiving_person', 'r', 'Receiving person', '收货人'),
    contact('landlord_contact', 'o', 'Mall / landlord contact', '商场／业主联系人'),
    // 3.3 Entrances and ceiling
    field('entrance_count', 'A13', 'number', 'r', 'Number of entrances', '入口数量'),
    field('entrance_widths', 'A13', 'text', 'r', 'Entrance widths', '入口宽度'),
    field(
      'ceiling_height_m',
      'A13',
      'number',
      'r',
      'Ceiling height from the floor (m)',
      '天花板离地高度（米）',
    ),
    field('ceiling_type', 'A13', 'enum', 'r', 'Ceiling type', '天花板类型', {
      options: ['Suspended', 'Concrete', 'Open'],
    }),
    field('facade_height_m', 'A13', 'number', 'o', 'Facade height from the floor (m)', '门面离地高度（米）'),
    field('door_molding_height_m', 'A13', 'number', 'o', 'Door molding height (m)', '门楣高度（米）'),
    // 3.4 Network and power
    field('network_type', 'A14', 'text', 'r', 'Network type', '网络类型', {
      guidanceEn: 'Never write a password here: credentials go directly to your Vionvision PM.',
      guidanceZh: '请勿在此填写密码：登录信息请直接交给 Vionvision 项目经理。',
    }),
    field('bandwidth_mbps', 'A14', 'number', 'r', 'Available bandwidth (Mbps)', '可用带宽（Mbps）'),
    field('free_ports', 'A14', 'number', 'r', 'Free PoE switch ports', 'PoE 交换机空闲端口数'),
    field('power_outlets', 'A14', 'yes_no_tbc', 'r', 'Enough power outlets', '电源插座是否足够'),
    field('ip_assignment', 'A14', 'enum', 'r', 'IP assignment', 'IP 分配方式', {
      options: ['DHCP', 'Static'],
    }),
    field('ip_list', 'A14', 'attachment_slot', 'c', 'List of static IP addresses', '静态 IP 地址清单', {
      condition: { field: 'ip_assignment', equals: 'Static' },
      ...ATTACHED,
    }),
    field('firewall_on_site', 'A14', 'yes_no_tbc', 'r', 'Firewall on site', '现场是否有防火墙'),
    // 3.5 Works and delivery
    field('install_window', 'A15', 'text', 'r', 'Working hours allowed for installation', '允许安装的时间段'),
    field('access_requirements', 'A15', 'text', 'r', 'Mall or landlord requirements', '商场或业主要求', {
      guidanceEn:
        'Insurance, deposit, qualifications, number of staff, own ladder. Write "none" if there are none.',
      guidanceZh: '保险、押金、资质、人数、自带梯子等。如无要求请填写“无”。',
    }),
    field('delivery_address', 'A15', 'text', 'r', 'Delivery address for the devices', '设备收货地址'),
    // 3.6 Attachments
    field('floor_plan', 'A16', 'attachment_slot', 'r', 'Floor plan', '平面图', {
      guidanceEn: 'With dimensions, display layout and ceiling heights. A rendering is welcome.',
      guidanceZh: '含尺寸、陈列布局和天花板高度，欢迎附效果图。',
    }),
    field('photos', 'A16', 'attachment_slot', 'r', 'Photos', '照片', {
      guidanceEn:
        'Entrance, ceiling, store overview, display tables, cabinet, PoE switch, power and network outlets.',
      guidanceZh: '入口、天花板、门店全景、陈列桌、机柜、PoE 交换机、电源插座和网络接口。',
    }),
    field(
      'cctv_layout',
      'A16',
      'attachment_slot',
      'o',
      'CCTV layout (CBox sites only)',
      'CCTV 布局图（仅 CBox 门店）',
      {
        guidanceEn: 'NVR channel number and direction of each camera, and a screenshot from each one.',
        guidanceZh: '每个摄像头的 NVR 通道号和方向，并附每个摄像头的截图。',
      },
    ),
    // §2 Readiness, checked 14 and 7 days before and settled by D−2 (go/no-go, R31, R36)
    ready(
      'c_power',
      'Power',
      '供电',
      'Power at each sensor position, or a PoE switch that will power the sensors.',
      '每个传感器位置有电源，或由 PoE 交换机供电。',
    ),
    ready(
      'c_network_switch',
      'PoE switch',
      'PoE 交换机',
      'Powered on, with one free port per sensor.',
      '已通电，每个传感器有一个空闲端口。',
    ),
    ready(
      'c_internet',
      'Internet access',
      '互联网访问',
      'The sensors reach the Vionvision EU cloud platform. Your PM sends the port list.',
      '传感器可访问 Vionvision 欧洲云平台。端口清单由项目经理提供。',
    ),
    ready(
      'c_static_ips',
      'IP addresses',
      'IP 地址',
      'Assigned to the sensors, or DHCP confirmed.',
      '已分配给传感器，或已确认使用 DHCP。',
    ),
    ready(
      'c_permits',
      'Permits',
      '许可',
      'Mall or landlord permits in place and installer documents submitted, if required.',
      '如有要求，商场或业主许可已办妥，安装人员文件已提交。',
    ),
    ready(
      'c_ceiling_access',
      'Ceiling access',
      '天花板可达',
      'The ceiling above each entrance can be reached: nothing blocks a ladder.',
      '每个入口上方的天花板可以到达，没有物品阻挡梯子。',
    ),
    ready(
      'c_store_access',
      'Store manager present',
      '店长在场',
      'The store manager or a delegate is there for the visit and may sign the acceptance form.',
      '店长或代表在安装时在场，并可签署验收单。',
    ),
    ready(
      'c_nvr',
      'NVR (CBox sites only)',
      'NVR（仅 CBox 门店）',
      'The NVR can be reached and camera stream access is agreed with your PM.',
      'NVR 可访问，并已与项目经理商定摄像头视频流的访问方式。',
      'o',
    ),
  ],
};
