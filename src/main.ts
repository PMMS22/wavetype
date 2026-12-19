import './styles/main.css';
import { mountApp } from './mountApp';

const root = document.getElementById('app');
if (root) {
  mountApp(root);
}
