// The Eclipse Syndicate: contract killers in tailored black.
import { MAT as M } from '../mesh.js';
import { finish } from './puppet_lib.js';
import { foot } from './eclipse_foot.js';
import { mach } from './eclipse_mach.js';
const a = [6, 0, 6, 5, 6, 0], C = { line: [.9, a], assault: [.9, a], marks: [.9, a], watch: [.9, a], support: [1.05, a], elite: [1, a], shock: [.9, a], heavy: [1.35, a], hero: [.95, a], jugg: [1.35, a], walker: [.95, [0, 0, 0, 0, 0]], titan: [1, [0, 0, 0, 0, 0, 0]] };
export default finish({ ...foot, ...mach }, C);
