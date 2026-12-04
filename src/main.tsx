import {createRoot} from 'react-dom/client';
import {App} from './App';
import './style.css';
const root=createRoot(document.getElementById('root')!);
async function start(){try{const response=await fetch('/data/destinations.json');if(!response.ok)throw Error();const places=await response.json();if(!Array.isArray(places)||!places.length)throw Error();root.render(<App places={places}/>)}catch{root.render(<main className="wrap interior"><h1>Каталог временно недоступен</h1><button onClick={start}>Повторить загрузку</button></main>)}}
start();
