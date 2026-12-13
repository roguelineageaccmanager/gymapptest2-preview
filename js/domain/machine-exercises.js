// Movements with distinct resistance or machine paths. The short search labels
// match the labels users commonly see on the machines.
const stack = 'machine';
const plates = 'plate-loaded machine';

export const MACHINE_EXERCISES = [
  {
    name: 'Dumbbell Seal Row', cat: 'back', equipment: 'dumbbell',
    aliases: ['dumbbell bench pull', 'prone high bench dumbbell row'],
    instructions: ['Lie face down on a high seal row bench with a dumbbell in each hand.', 'Keep your chest supported as you draw both elbows back. Lower both weights under control.'],
  },
  {
    name: 'Viking Press', cat: 'shoulders', equipment: plates,
    aliases: ['strongman viking press', 'standing parallel lever press'],
    instructions: ['Face the lever and take the two parallel handles at shoulder height.', 'Press both handles upward along the arc of the lever, then lower under control.'],
  },
  {
    name: 'Alternating Ski Erg', cat: 'conditioning', equipment: stack,
    aliases: ['single pole ski erg', 'alternating arms skierg'],
    instructions: ['Face the ski ergometer with one handle in each hand.', 'Alternate downward pulls, recovering one hand as the other travels toward the hip.'],
  },
  {
    name: 'Machine Low Row', cat: 'back', equipment: stack,
    aliases: ['low row machine', 'stack low row', 'selectorized low row', 'chest supported stack row'],
    instructions: ['Adjust the seat and chest pad until you can reach the handles comfortably.', 'Keep your chest supported and pull toward your lower ribs. Return the handles slowly.'],
  },
  {
    name: 'Machine Lat Pulldown', cat: 'back', equipment: stack,
    aliases: ['stack pulldown', 'selectorized pulldown', 'lever lat pulldown weight stack'],
    instructions: ['Face the machine and adjust the seat and thigh restraint.', 'Pull the fixed handles down along their arc without swinging your torso. Return to a comfortable overhead position.'],
  },
  {
    name: 'Vertical Traction Machine', cat: 'back', equipment: stack,
    aliases: ['vertical traction', 'outward facing pulldown', 'back supported pulldown'],
    instructions: ['Sit facing away from the stack with your back against the pad.', 'Pull the overhead handles down along their forward arc. Keep your back supported while releasing them.'],
  },
  {
    name: 'Rear Delt Row Machine', cat: 'shoulders', equipment: stack,
    aliases: ['rear delt row', 'upper back machine', 'selectorized high elbow row'],
    instructions: ['Set the seat so the handles are near shoulder height.', 'Pull your elbows back and out while keeping your shoulders down. Slowly straighten your arms.'],
    secondaryMuscles: ['back'],
  },
  {
    name: 'Total Abdominal Machine', cat: 'abs', equipment: stack,
    aliases: ['total abdominal', 'dual action abdominal crunch'],
    instructions: ['Sit with your feet supported and hold the handles as shown on the machine.', 'Press into the foot support to stabilize your pelvis while you curl your ribs toward your hips. Return slowly.'],
  },
  {
    name: 'Rotary Torso Machine', cat: 'abs', equipment: stack, unilateral: true,
    aliases: ['rotary torso', 'torso rotation machine', 'rotational core machine'],
    instructions: ['Set the starting position so the rotation is comfortable and secure yourself against the pads.', 'Turn slowly through a controlled range. Reset the position and train the opposite direction.'],
  },
  {
    name: 'Selectorized Squat', cat: 'quads', equipment: stack,
    aliases: ['weight stack squat machine', 'stack squat machine', 'pin loaded squat'],
    instructions: ['Set a light weight and adjust the starting position before stepping onto the platform.', 'Keep your feet flat as you lower along the machine’s path, then stand and return the machine to its stop.'],
  },
  {
    name: 'Glute Press Machine', cat: 'hips', equipment: stack, unilateral: true,
    aliases: ['glute press', 'stack rear kick', 'selectorized glute kickback'],
    instructions: ['Set the knee support for the supporting leg and brace your torso on the pad.', 'Press the lever back with the working leg without twisting your pelvis. Return slowly and repeat on the other side.'],
  },
  {
    name: 'Standing Hip Abduction Machine', cat: 'hips', equipment: stack, unilateral: true,
    aliases: ['multi hip abduction', 'standing single leg abductor'],
    instructions: ['Set the roller against the outside of the working leg and hold the support.', 'Move the leg out without leaning or rotating your pelvis. Return slowly, then switch legs.'],
  },
  {
    name: 'Standing Hip Adduction Machine', cat: 'hips', equipment: stack, unilateral: true,
    aliases: ['multi hip adduction', 'standing single leg adductor'],
    instructions: ['Set the roller against the inside of the working leg and hold the support.', 'Bring the leg in toward your midline without twisting. Return slowly, then switch legs.'],
  },
  {
    name: 'Standing Hip Flexion Machine', cat: 'hips', equipment: stack, unilateral: true,
    aliases: ['multi hip flexion', 'machine knee drive'],
    instructions: ['Position the roller on the front of the working thigh and stand upright.', 'Lift your thigh forward without leaning back. Lower under control, then switch legs.'],
  },
  {
    name: 'Standing Hip Extension Machine', cat: 'hips', equipment: stack, unilateral: true,
    aliases: ['multi hip extension', 'standing hip extension lever'],
    instructions: ['Position the roller behind the working thigh and hold the support.', 'Drive your thigh back without arching your lower back. Return under control, then switch legs.'],
  },
  {
    name: 'Plate-Loaded Rear Kick', cat: 'hips', equipment: plates, unilateral: true,
    aliases: ['plate loaded glute kickback', 'lever rear kick'],
    instructions: ['Load the machine, brace your torso against the support and place the working foot on the pedal.', 'Press the pedal back without twisting your hips. Return slowly, then switch legs.'],
  },
  {
    name: 'Plate-Loaded Standing Abductor', cat: 'hips', equipment: plates,
    aliases: ['standing plate loaded hip abduction', 'standing abductor machine'],
    instructions: ['Stand with both feet supported and position your legs against the pads.', 'Open your knees along the machine path without rocking your torso. Return the pads under control.'],
  },
  {
    name: 'Plate-Loaded Standing Leg Curl', cat: 'hamstrings', equipment: plates, unilateral: true,
    aliases: ['standing plate loaded hamstring curl', 'single leg standing plate loaded curl'],
    instructions: ['Align the machine pivot with the working knee and put the roller above your heel.', 'Curl your heel up while keeping your hips against the pad. Lower slowly and repeat on the other leg.'],
  },
  {
    name: 'Curved Treadmill Run', cat: 'conditioning', kind: 'cardio', equipment: stack,
    instructions: ['Start slowly while holding the rails until you are comfortable with the self-powered belt.', 'Log your elapsed time. Put distance and any resistance setting in the set note.'],
  },
  {
    name: 'Variable-Stride Elliptical', cat: 'conditioning', kind: 'cardio', equipment: stack,
    instructions: ['Start with a comfortable stride and let it lengthen gradually as you build pace.', 'Log elapsed time and note your stride or resistance setting if you want to compare sessions.'],
  },
  {
    name: 'Upper Body Ergometer', cat: 'conditioning', kind: 'cardio', equipment: stack,
    instructions: ['Adjust the crank height so you can turn it comfortably without shrugging or reaching.', 'Pedal smoothly with your arms and log elapsed time. Put resistance or distance in the set note.'],
  },
];
