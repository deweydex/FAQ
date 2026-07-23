import { render } from 'preact';
import { App } from './App.jsx';
import { getSettings, applySettings } from './lib/theme.js';
import './app.css';

applySettings(getSettings());

render(<App />, document.getElementById('app'));
