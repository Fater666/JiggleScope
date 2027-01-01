// Keep the section keys used by the layout separate from displayed names.
export const sectionNames={
  Motion:'动作','Butt geometry':'臀部形状',Character:'体型','Face & hair':'面部与发型',
  'Scene & camera':'场景与相机','Studio lighting':'灯光','Butt tissue':'臀部软组织',
  Pelvis:'骨盆','Tissue properties':'胸部软组织',Geometry:'轮廓与位置',Anatomy:'组织与外观',
  Clothing:'服装','Lower clothing':'下装',Environment:'环境',Contact:'接触',Simulation:'模拟设置'
}
export const parameterTips={
  gravityPull:'调节朝胸前的持续牵引。只影响新版关节，不改变全局重力或动作速度。',
  gravitySpread:'仰卧时根据胸壁方向的重力、实际压缩和外展调节形变。0% 恢复原来的仰卧响应，100% 为新版默认值。',
  poseAngle:'90° 为水平俯身，0° 为直立，−90° 为仰卧。',
  jointSoftness:'滑块到 1000%，点击数值可输入到 10000%。控制整体关节的回弹。',
  skinSoftness:'滑块到 1000%，点击数值可输入到 10000%。控制表层节点的局部形变。',
  rotationSpring:'调节俯仰与侧摆的弹簧强度，100% 为原值。',
  depthSpring:'调节胸壁法向的回弹强度，保留独立的服装承托。',
  surfaceSpring:'按原预设的弹簧值调整各软体点，100% 为原值。',
  surfaceDamping:'调节表面点的局部振动衰减，100% 为原值。',
  surfaceMass:'软体点相对于人物原始设置的质量倍率。',
  surfaceTravel:'每个表面点相对主关节可移动的行程倍率。',
  jointMassOverride:'0 表示自动校准。大于 0 时直接指定单侧主关节质量，单位为 kg。',
  quickness:'0% 为默认响应速度。负值更慢，正值更快。',
  excursion:'允许关节移动的最大范围。100% 为默认行程。',
  rotationDamping:'调高后，旋转摆动更快停止。',
  depthDamping:'调高后，前后方向的余振更快停止。',
  breastSize:'100% 是人物预设。VaM 上身素模的 750% 对应 Breasts Size = 1。',
  elastic:'越低越容易形变，越高回弹力越强。',
  viscosity:'调高后晃动更快停止，调低后余振更久。',
  rigidity:'调高会加强结构对拉伸的抵抗。',
  ligament:'调低后内部牵引减弱，整体更容易摆动。',
  stretch:'越高越容易拉长，也会放宽位移限制。',
  compress:'越高越容易压缩局部体积。',
  volume:'调高后，局部受压时更容易保持原体积。',
  skin:'调高后表面更难拉伸。',
  support:'服装对运动的限制。调低后摆动通常更明显。',
  pressure:'控制按压工具的力度。调高后可压得更深。',
  grip:'控制抓取时组织跟随手指的程度。',
  speed:'改变动作节奏会影响惯性。只看慢动作请用底部播放倍速。',
  hz:'每秒计算物理运动的次数。',
  grid:'提高分辨率可以增加物理节点，也会增加计算量。'
}

export const nativeHelp=`
<p><strong>视角与交互</strong>　右键拖动环绕观察，滚轮缩放，<strong>F</strong> 还原视角；<strong>1</strong> 旋转模型，<strong>2</strong> 移动躯干，<strong>3</strong> 抓取，<strong>4</strong> 按压，<strong>5</strong> 手掌挤压，<strong>6 / 7</strong> 拉扯与滑动布料，<strong>8</strong> 切换外衣或肩带，<strong>Esc</strong> 松开全部接触。</p>
<p><strong>播放与调参</strong>　<strong>空格</strong> 暂停/继续，<strong>.</strong> 单步前进，<strong>R</strong> 重新开始，<strong>/</strong> 搜索参数，<strong>Ctrl+Z / Ctrl+Shift+Z</strong> 撤销与重做。点击数值可直接精确输入，回转箭头重置单项。</p>
<p><strong>关节与软体物理</strong>　「弹簧 / 阻尼 / 目标角」控制主关节摆动，「距离上限」限制表层软体节点相对目标的位移。支持导入或导出单人物 <code>.vap</code> / 场景 JSON 的物理参数块，并在 A/B 窗口中同步对比不同参数或求解器。</p>`
export const helpText=`
<p><strong>视角与交互</strong>　右键拖动环绕观察，滚轮缩放，<strong>F</strong> 还原视角；<strong>1</strong> 旋转模型，<strong>2</strong> 移动躯干，<strong>3</strong> 抓取，<strong>4</strong> 按压，<strong>5</strong> 手掌挤压，<strong>6 / 7</strong> 拉扯与滑动布料，<strong>8</strong> 切换外衣或肩带，<strong>Esc</strong> 松开全部接触。</p>
<p><strong>播放与调参</strong>　<strong>空格</strong> 暂停/继续，<strong>.</strong> 单步前进，<strong>R</strong> 重新开始，<strong>/</strong> 搜索参数。点击数值可直接精确输入，回转箭头重置单项；底部红点可录制最长 30 秒回放。</p>
<p><strong>对比与分享</strong>　可通过顶部「对比」开启 A/B 同步对比，调节服装承托、面料张力或不同人物体型，并通过「预设」保存当前配置或复制分享链接。</p>`
