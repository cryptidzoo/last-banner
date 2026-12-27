// The Orrery Ascendancy: clockwork astronomers correcting the heavens by force.
import { finish } from './puppet_lib.js';
import { foot } from './orrery_foot.js';
import { mach } from './orrery_mach.js';
const C = { line: [.95, [5, 5, 6, 0, 5, 0]], assault: [.95, [1, 1, 0, 0, 6, 0]], marks: [.95, [5, 5, 5, 0, 6, 5]], watch: [.95, [5, 5, 5, 0, 6, 5]], support: [1.1, [6, 6, 5, 0, 6, 7]], elite: [1.2, [1, 0, 0, 0, 1, 1]], shock: [1, [6, 6, 0, 0, 6, 0]], heavy: [1.35, [13, 13, 0, 0, 1, 0]], jugg: [1.4, [0, 0, 0, 0, 0, 0]], hero: [1, [5, 5, 6, 0, 5, 0]], titan: [1.35, [0, 1, 0, 0, 0, 0]] };
export default finish({ ...foot, ...mach }, C);
