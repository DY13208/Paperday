const fs=require('fs')
const icons={}
for(const key of 'lock-keyhole copy bold italic strikethrough highlighter image-plus chevron-up sliders-horizontal calendar-range grip-vertical layers list sunrise inbox power panel-top-close cloud network sparkles server cpu blocks refresh-cw key-round cable shield-check chevron-down audio-waveform file-text mic mic-off audio-lines video monitor play pause square history file-audio file-video headphones circle-stop circle-plus pin minus x list-checks clock-3 circle-check sticky-note plus check ellipsis pencil trash-2 chevron-down rotate-ccw search arrow-left star square-pen download upload settings-2 settings palette calendar-days cat dumbbell shopping-bag wallet plane heart coffee music camera palette flower-2 sun moon gamepad-2 gift utensils car bike mountain trees paw-print baby graduation-cap laptop code-xml mail phone users message-circle target trophy alarm-clock flag rocket lightbulb clapperboard headphones stethoscope cake map-pin umbrella chevron-left chevron-right briefcase-business house book-open bookmark calendar-plus picture-in-picture-2 external-link'.split(' ')){
 icons[key]=fs.readFileSync('node_modules/lucide-static/icons/'+key+'.svg','utf8').replace(/<!--.*-->/,'').replace('stroke-width="2"','stroke-width="1.7"')
}
fs.writeFileSync('app/icons.js','const icons='+JSON.stringify(icons))
for(const [a,b] of [['@fontsource/nunito/LICENSE','nunito.txt'],['@fontsource/nunito/files/nunito-latin-800-normal.woff2','nunito.woff2'],['lucide-static/LICENSE','lucide.txt'],['@fontsource/caveat/LICENSE','caveat.txt'],['@fontsource/caveat/files/caveat-latin-500-normal.woff2','pen.woff2']])fs.copyFileSync('node_modules/'+a,'app/'+b)
const {Resvg}=require('@resvg/resvg-js')
// NB-15: app/icon.png is the colored Silk Paper Ribbon icon and is no longer rendered from mark.svg.
if(!fs.existsSync('app/icon.png'))throw Error('app/icon.png missing')




