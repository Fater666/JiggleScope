// Keep the section keys used by the layout separate from displayed names.
export const sectionNames={
  Motion:'Motion','Studio lighting':'Lighting',
  'Tissue properties':'Chest Tissue',Geometry:'Contour & Position',Anatomy:'Tissue & Appearance',
  Clothing:'Clothing',Environment:'Environment',Contact:'Contact',Simulation:'Simulation'
}
export const parameterTips={
  gravityPull:'Adjusts sustained forward pull toward the chest. Applies only to the new joint mode without altering global gravity or motion speed.',
  gravitySpread:'Adjusts supine deformation from chest-wall gravity, compression, and lateral spread. 0% restores legacy supine response; 100% is the new default.',
  poseAngle:'90° is horizontal prone, 0° is upright, and −90° is supine.',
  jointSoftness:'Slider goes to 1000%; click the value to enter up to 10000%. Controls overall joint rebound.',
  skinSoftness:'Slider goes to 1000%; click the value to enter up to 10000%. Controls local surface-node deformation.',
  rotationSpring:'Scales pitch and yaw spring stiffness; 100% is the original value.',
  depthSpring:'Scales chest-normal rebound stiffness while keeping garment support independent.',
  surfaceSpring:'Scales each soft-body vertex spring relative to its preset value; 100% is original.',
  surfaceDamping:'Scales local damping of surface-vertex oscillations; 100% is original.',
  surfaceMass:'Mass multiplier for surface vertices relative to the character preset.',
  surfaceTravel:'Travel-limit multiplier for each surface vertex relative to the primary joint.',
  jointMassOverride:'0 uses automatic calibration. Values above 0 directly set single-side primary joint mass in kg.',
  quickness:'0% is default responsiveness. Negative values are slower; positive values are faster.',
  excursion:'Maximum allowed joint travel range. 100% is the default excursion.',
  rotationDamping:'Higher values damp rotational sway more quickly.',
  depthDamping:'Higher values damp front-back after-oscillation more quickly.',
  breastSize:'100% is the character preset. On VaM upper-body figures, 750% corresponds to Breasts Size = 1.',
  elastic:'Lower values deform more easily; higher values increase rebound force.',
  viscosity:'Higher values damp motion faster; lower values allow longer oscillation.',
  rigidity:'Higher values increase structural resistance to stretching.',
  ligament:'Lower values weaken internal pull so tissue swings more freely.',
  stretch:'Higher values allow greater elongation and relax displacement limits.',
  compress:'Higher values make local volume easier to compress.',
  volume:'Higher values preserve original volume more strongly under local compression.',
  skin:'Higher values make the outer surface stiffer against stretching.',
  support:'How strongly the garment restricts motion. Lower values allow more movement.',
  stockingDenier:'Nylon yarn density from 8D ultra-sheer to 60D opaque velvet. Lower denier shows more skin and pasties underneath.',
  stockingElastic:'Controls stocking stretch resilience, recoil snap speed, and tear resistance (20% rips easily, 95% stretches far).',
  pressure:'Controls the force of the press tool. Higher values indent deeper.',
  grip:'Controls how tightly tissue follows the pointer during grabs.',
  speed:'Changing motion cadence alters inertia. Use the playback speed menu at the bottom for slow motion.',
  tiltGain:'Tilts the gravity pull on soft tissue and cloth as you tilt your phone, without rotating the body.',
  shakeGain:'Scales the shake and wrist-flick force applied directly to soft tissue and cloth.',
  hz:'Physics solver substeps computed per second.',
  grid:'Higher resolution adds more physics nodes at increased compute cost.'
}

export const nativeHelp=`
<p><strong>Camera &amp; Tools</strong> — Right-drag to orbit, scroll to zoom, <strong>F</strong> to reset view; <strong>1</strong> Rotate model, <strong>2</strong> Move torso, <strong>3</strong> Grab, <strong>4</strong> Press, <strong>5</strong> Palm squeeze, <strong>6 / 7</strong> Pull &amp; slide cloth, <strong>8</strong> Unfasten or remove garment/pasties, <strong>Esc</strong> to release all contacts.</p>
<p><strong>Playback &amp; Controls</strong> — <strong>Space</strong> to play/pause, <strong>.</strong> to step one frame, <strong>R</strong> to restart, <strong>/</strong> to search parameters, <strong>Ctrl+Z / Ctrl+Shift+Z</strong> to undo/redo. Click any readout to type an exact value, or use its reset arrow.</p>
<p><strong>Joint &amp; Soft Physics</strong> — Spring, Damper, and Target Angle govern the primary joint swing, while Distance Limit caps surface-node travel. Import or export single-person <code>.vap</code> / scene JSON physics blocks and compare settings or solvers side by side in A/B mode.</p>`
export const helpText=`
<p><strong>Camera &amp; Tools</strong> — Right-drag to orbit, scroll to zoom, <strong>F</strong> to reset view; <strong>1</strong> Rotate model, <strong>2</strong> Move torso, <strong>3</strong> Grab, <strong>4</strong> Press, <strong>5</strong> Palm squeeze, <strong>6 / 7</strong> Pull &amp; slide cloth, <strong>8</strong> Unfasten or remove garment/pasties, <strong>Esc</strong> to release all contacts.</p>
<p><strong>Playback &amp; Controls</strong> — <strong>Space</strong> to play/pause, <strong>.</strong> to step one frame, <strong>R</strong> to restart, <strong>/</strong> to search parameters. Click any readout to type an exact value, or use its reset arrow; click the red dot at the bottom to record up to a 30-second replay.</p>
<p><strong>Compare &amp; Share</strong> — Open <strong>Compare</strong> from the top bar for synchronized A/B studies across garments, fabric tension, or figures, and open <strong>Presets</strong> to save your setup or copy a shareable link.</p>`
