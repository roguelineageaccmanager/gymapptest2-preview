import { loadState } from '../../js/state.js';
import { openEquipmentGuide, openGuideLibrary } from '../../js/ui/equipment-guide.js';
import { applyTheme } from '../../js/ui/theme.js';
import { openTutorial, openWhatsNew, maybeShowTutorial } from '../../js/ui/tutorial.js';
import { html } from '../../js/core/dom.js';
import { openSheet } from '../../js/ui/sheet.js';

const params = new URLSearchParams(location.search);
const samples = [
  { id: 'leg extension', name: 'Leg Extension' },
  { id: 'triceps pushdown', name: 'Triceps Pushdown' },
  { id: 'lat pulldown', name: 'Lat Pulldown' },
];
const integrations = params.has('without') ? {} : {
  getExerciseGuide: id => samples.find(item => item.id === id),
  searchExerciseGuide: query => samples.filter(item => item.name.toLowerCase().includes(query.toLowerCase())),
  getGuideMedia(kind, key) {
    if (!params.has('media')) return null;
    if (kind === 'equipment' && key === 'weight-stack-machine') {
      return { thumbnail: '/fixture-guide-photo.svg', alt: 'Test card for a weight stack' };
    }
    return kind === 'attachment' && key === 'rope' ? { thumbnail: '/missing-guide-image.svg' } : null;
  },
  openExerciseGuide({ exerciseId, trigger, onSelect }) {
    trigger.dataset.previewOpened = exerciseId;
    document.documentElement.dataset.fixtureSelectCallback = String(Boolean(onSelect));
    void openSheet({ title: samples.find(item => item.id === exerciseId)?.name,
      navigation: 'back', body: html`<p>Agent A preview fixture</p>` });
  },
};

const base = params.get('theme') || 'dark';
applyTheme({
  theme: { base }, glassSurfaces: params.has('glass'),
  clearBackgrounds: params.has('clear'), keepOutlines: params.has('clear'),
  ...(params.has('highlight') ? { selectedColor: '#dbb1e9', selectedTextColor: '#231329' } : {}),
});

document.querySelector('#fixture-guide').onclick = ({ currentTarget: trigger }) =>
  openGuideLibrary({ section: params.get('section') || 'equipment', trigger, integrations });
document.querySelector('#fixture-attachment').onclick = ({ currentTarget: trigger }) =>
  openEquipmentGuide({ kind: 'attachment', id: 'rope', trigger, integrations });
document.querySelector('#fixture-missing').onclick = ({ currentTarget: trigger }) =>
  openEquipmentGuide({ kind: 'equipment', id: 'missing-model', trigger, integrations });
document.querySelector('#fixture-tour').onclick = () => openTutorial();
document.querySelector('#fixture-whats-new').onclick = () => openWhatsNew();
if (params.has('gated')) document.documentElement.setAttribute('data-account-required', '');
if (params.has('automatic')) { loadState(); maybeShowTutorial(); }
document.documentElement.dataset.fixtureReady = '1';
