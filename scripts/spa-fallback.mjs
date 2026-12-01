// GitHub Pages has no server-side routing. When someone opens a deep link such
// as /App/journal directly, Pages serves 404.html. Making 404.html a copy of
// index.html lets the app load and show the right page.
import { copyFileSync } from 'node:fs';
copyFileSync('dist/index.html', 'dist/404.html');
console.log('Copied dist/index.html to dist/404.html for deep links.');
