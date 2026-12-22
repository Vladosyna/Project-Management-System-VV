// D-70 — the acceptance a client confirms, as checklists. S: Installation Acceptance Form, CIP-S §5.3 (the customer's five
// questions). L: Acceptance Certificate, CIP-L §7. The names are the documents of SOP-DEL-04 §3 step 8. "Open items with
// target dates" (CIP-L §7) are the items answered "later": they do not delay acceptance unless marked as blocking.
const item = (key: string, labelEn: string, labelZh: string, guidanceEn: string, guidanceZh: string) => ({
  key,
  section: 'A',
  type: 'checklist_item' as const,
  requirement: 'required' as const,
  answeredBy: 'market' as 'market' | 'vionvision',
  labelEn,
  labelZh,
  guidanceEn,
  guidanceZh,
});

export const acceptanceFormS = {
  name: 'Installation Acceptance Form',
  version: 1,
  fields: [
    item(
      'a_installed',
      'Equipment installed',
      '设备已安装',
      'All listed equipment is installed correctly and securely.',
      '清单中的所有设备均已正确、牢固地安装。',
    ),
    item(
      'a_position',
      'Sensor positions',
      '传感器位置',
      'Sensors are positioned without interfering with existing equipment.',
      '传感器的位置不影响现有设备。',
    ),
    item(
      'a_coverage',
      'Counting coverage',
      '计数覆盖范围',
      'Counting covers the full width of every entrance.',
      '计数覆盖每个入口的全部宽度。',
    ),
    item(
      'a_cabinet',
      'Cabinet or rack',
      '机柜或机架',
      'Cabinet or rack equipment is tidy and labelled.',
      '机柜或机架内的设备整洁并贴有标签。',
    ),
    item(
      'a_briefing',
      'Store manager briefed',
      '已向店长说明',
      'The store manager knows the sensor locations, power and network, and what not to touch.',
      '店长已了解传感器位置、电源和网络，以及不应触碰的部分。',
    ),
  ],
};

const document = (key: string, labelEn: string, labelZh: string) =>
  item(key, labelEn, labelZh, 'Handover document received and reviewed.', '已收到并审阅该交付文件。');

export const acceptanceCertificateL = {
  name: 'Acceptance Certificate',
  version: 1,
  fields: [
    item(
      'l_scope',
      'Scope accepted',
      '范围已验收',
      'Devices are installed and commissioned as agreed.',
      '设备已按约定安装并调试。',
    ),
    document('l_atr', 'Accuracy Test Report (ATR)', '准确率测试报告（ATR）'),
    document('l_ehl', 'Equipment Handover List (EHL)', '设备移交清单（EHL）'),
    document('l_pcs', 'Project Completion Summary (PCS)', '项目完工总结（PCS）'),
    document('l_as_built', 'As-built drawings', '竣工图'),
    document('l_points', 'Point table', '点位表'),
    document('l_training', 'Training sign-in', '培训签到表'),
    item(
      'l_accuracy',
      'Accuracy verification',
      '准确率验证',
      'The result meets the agreed threshold.',
      '结果达到约定的标准。',
    ),
  ],
};
