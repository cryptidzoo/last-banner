// The Puppet Regency: a dead court's marionettes, still acting out its orders.
import { MAT as M } from '../mesh.js';
import { finish } from './puppet_lib.js';
import { foot } from './puppet_foot.js';
import { big } from './puppet_big.js';
import { mach } from './puppet_mach.js';
const C = { line: [1, [1, 0, 5, 14, 0, 14]], assault: [1, [0, 0, 0, 1]], marks: [.95, [0, 6, 6, 14]], support: [1.1, [1, 0, 1, 14]], watch: [.95, [0, 6, 6, 14]], elite: [1, [5, 1, 5, 1, 1, 14]], shock: [1, [13, 13, 13, 13]], heavy: [1.25, [1, 0, 1, 0]], jugg: [1.4, [5, 0, 0, 1]], hero: [1, [0, 0, 0, 14]], walker: [1, [1, 1, 0, 13, 1, 14]], titan: [1.45, [1, 0, 5, 0, 0, 14]] };
export default finish({ ...foot, ...big, ...mach }, C);
