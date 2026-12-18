import '@fontsource-variable/geist';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource-variable/geist-mono';
import './styles/base.css';
import './styles/prose.css';

import { BlogViewerApp } from './app';

const appRoot = document.getElementById('app');
if (appRoot) {
  new BlogViewerApp(appRoot);
}
