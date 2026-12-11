import {readFile} from 'node:fs/promises';
import path from 'node:path';

// These independently released components kept their original dependency versions.
const pins = {
  'ai-advisor': {
    'knowledge-native.mjs': 'knowledge-native.mjs',
    'knowledge-workspace-store.mjs': 'knowledge-workspace-store.mjs',
    'knowledge-proposals.mjs': 'knowledge-proposals.mjs',
    'plugin-packages.mjs': 'plugin-packages.mjs',
    'browser-release.mjs': 'browser-release-2.3.0.mjs',
  },
  'knowledge-base': {
    'plugin-packages.mjs': 'plugin-packages.mjs',
    'browser-release.mjs': 'browser-release-2.3.0.mjs',
  },
  'timetable-import': {'browser-release.mjs': 'browser-release-2.4.0.mjs'},
};

export function productionInputs(component) {
  const files = pins[component];
  if (process.env.MINDSTELLAR_PRODUCTION_BUILD !== '2.4.1' || !files) return [];
  return [{
    name: 'production-component-inputs',
    setup(build) {
      const dir = path.join(build.initialOptions.absWorkingDir, 'modules');
      build.onLoad({filter: /\.mjs$/}, async ({path: source}) => {
        const pin = files[path.basename(source)];
        if (!pin || path.dirname(source) !== dir) return;
        const contents = await readFile(new URL('../release-inputs/2.4.1/' + pin, import.meta.url));
        return {contents, resolveDir: dir};
      });
    },
  }];
}
