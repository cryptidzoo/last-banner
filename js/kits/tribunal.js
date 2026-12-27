// The Voltaic Tribunal: judges whose sentences are delivered in volts.
import { finish } from './puppet_lib.js';
import { foot } from './tribunal_foot.js';
import { mach } from './tribunal_mach.js';
const C = { line: [.95, [5, 5, 6, 0, 6, 0]], assault: [1, [6, 6, 0, 0, 5, 0]], marks: [.95, [6, 6, 6, 0, 6, 6]], watch: [.95, [6, 6, 6, 0, 6, 6]], support: [1.1, [7, 7, 0, 0, 7, 7]], elite: [1.05, [5, 0, 5, 0, 5, 0]], shock: [.95, [6, 6, 0, 0, 6, 0]], heavy: [1.35, [1, 0, 0, 0, 5, 0]], jugg: [1.4, [0, 1, 0, 0, 0, 0]], hero: [1, [5, 5, 5, 0, 5, 0]], titan: [1.35, [1, 1, 0, 0, 0, 0]] };
export default finish({ ...foot, ...mach }, C);
