// The checklist of an installation day (Vionvision "安装 SOP 核对清单", Vlad 24 Dec; Smart Sensor Installation Guide, section D).
// Vionvision answers it while the crew works; the client's market never sees it. A photo or a message is the evidence. The
// new password is never written here (SOP-DEL-04 §4).
const item = (
  key: string,
  [labelEn, guidanceEn]: readonly [string, string],
  [labelZh, guidanceZh]: readonly [string, string],
  requirement: 'required' | 'optional' = 'required',
) => ({
  ...{ key, section: 'A', type: 'checklist_item' as const, requirement },
  ...{ answeredBy: 'vionvision' as const, labelEn, labelZh, guidanceEn, guidanceZh },
});

export const installationChecklist = {
  name: 'Installation day checklist',
  version: 1,
  fields: [
    item(
      'i_briefed',
      [
        'Crew has the store details',
        'Store, contact person and how the password is changed are with the crew.',
      ],
      ['已发工队安装信息', '门店、联络人和密码更换方式已发给工队。'],
    ),
    item(
      'i_arrived',
      ['Crew at the store', 'Photo of the shop front from the crew.'],
      ['工队已到店', '工队发来店铺门头照片。'],
    ),
    item(
      'i_holes',
      ['Drilling points set', 'Photo of the points, agreed before drilling.'],
      ['开孔点位置已确定', '开孔前确认点位照片。'],
    ),
    item(
      'i_cabling',
      ['Cabling finished', 'The crew confirms that every cable is in place.'],
      ['走线完毕', '工队确认所有网线已布好。'],
    ),
    item(
      'i_positions',
      ['Sensor positions confirmed', 'The crew sends the drawing with the positions; it matches the plan.'],
      ['安装位置已确认', '工队给出安装位置确认图，与方案一致。'],
    ),
    item(
      'i_view',
      [
        'View clear and in the right direction',
        'Screenshot of each sensor’s view; 2.0–2.5 m from the shop front to the entrance are in it.',
      ],
      ['画面清晰，朝向正确', '每台传感器的画面截图；画面里看到门头距入口 2.0–2.5 m。'],
    ),
    item(
      'i_ports',
      ['PoE port of each device known', 'Which device is on which port of the switch.'],
      ['每台设备对应的 PoE 端口已确认', '交换机的哪个端口接哪台设备。'],
    ),
    item(
      'i_found',
      ['Every device found by Vion Assistant', 'The number found equals the number installed.'],
      ['文安交付助手可搜索到所有设备', '搜索到的数量与安装数量一致。'],
    ),
    item(
      'i_online',
      [
        'Every device online, serial numbers taken',
        'System Info of each sensor: network connected, platform online, data center correct. Serial numbers go to Devices.',
      ],
      [
        '设备在线，序列号已获取',
        '每台传感器的系统信息：网络已连接、平台在线、数据中心正确。序列号录入设备页。',
      ],
    ),
    item(
      'i_password',
      [
        'Default password changed',
        'We checked it with the crew on each device. Never write the password here or send it in a chat.',
      ],
      ['默认密码已更改', '已与工队逐台核对。切勿在此填写密码，也不要在聊天中发送。'],
    ),
    item(
      'i_photos',
      ['Photos of the installed sensors', 'One of each point as it is installed.'],
      ['实际安装点位照片', '每个点位安装完成后的照片。'],
    ),
    item(
      'i_clean',
      ['Site left clean', 'No dirt, nothing left behind; we told the crew that it may pack up.'],
      ['现场清理干净整洁', '现场无污渍、无遗落；我方确认后工队方可收拾。'],
    ),
    item(
      'i_filed',
      ['Papers and photos filed', 'They are in the store’s folder.'],
      ['资料已归档', '资料已上传到门店文件夹。'],
    ),
    item(
      'i_update',
      ['Devices updated', 'Only if an update is needed.'],
      ['设备更新', '仅在需要更新时填写。'],
      'optional',
    ),
  ],
};
