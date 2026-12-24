import type { ReactNode } from 'react'

/** Os desenhos pequenos dos estilos que têm a mesma forma em todas as páginas, para a janela do Layout. */
export const MINIS: Record<'numeros' | 'origem' | 'mural' | 'orbita' | 'degraus' | 'cidade' | 'capa', ReactNode> = {
  numeros: <><path d="M0 28H98M0 56H98" className="z g" />{[8, 41, 74].flatMap((x) => [10, 38].map((y) => <rect key={x + '-' + y} x={x} y={y} width="26" height="13" rx="3.5" className="cc" />))}</>,
  origem: <><path d="M34 14C58 14 50 30 72 30M34 32H72M34 50C58 50 50 34 72 34" className="z g" />{[8, 26, 44].map((y) => <rect key={y} x="7" y={y} width="28" height="12" rx="4" className="cc" />)}<rect x="75" y="22" width="26" height="20" rx="4" className="tc" /></>,
  mural: <><rect x="6" y="7" width="46" height="50" rx="2" className="tc" />{[[55, 7, 22, 23], [80, 7, 22, 23], [55, 33, 47, 24]].map(([x, y, w, h]) => <rect key={x + '-' + y} x={x} y={y} width={w} height={h} rx="2" className="cc" />)}</>,
  orbita: <><path d="M54 9A23 23 0 0 1 74 43M71 47A23 23 0 0 1 37 47M34 43A23 23 0 0 1 51 9" className="z g" /><circle cx="54" cy="32" r="14" className="tc" /><rect x="84" y="28" width="17" height="8" rx="3" className="cc" /><rect x="7" y="28" width="17" height="8" rx="3" className="cc" /></>,
  degraus: <>{[[6, 9], [30, 21], [54, 33], [78, 45]].map(([x, y], k) => <rect key={x} x={x} y={y} width="24" height={58 - y} className={k ? 'cc' : 'tc'} />)}<path d="M6 9H30M30 21H54M54 33H78M78 45H102" className="z g" /></>,
  cidade: <>{[[6, 14, 30, 5], [42, 28, 18, 3], [66, 20, 16, 3], [88, 34, 14, 2]].map(([x, y, w, c], k) => <g key={x}><rect x={x} y={y} width={w} height={56 - y} className={k ? 'cc' : 'tc'} /><path d={`M${x} ${y}H${x + w}`} className="z g" />{Array.from({ length: c * Math.floor((50 - y) / 7) }, (_, i) => <rect key={i} x={x + 2.5 + (i % c) * 5.4} y={y + 5 + Math.floor(i / c) * 7} width="3.2" height="4" className={k ? 'tc' : 'cc'} />)}</g>)}<path d="M0 58H108" className="z g" /></>,
  capa: <><path d="M6 8H102" className="z g" /><rect x="6" y="13" width="74" height="9" rx="1.5" className="tc" /><rect x="6" y="25" width="50" height="9" rx="1.5" className="tc" /><path d="M39 42V60M72 42V60" className="l" />{[6, 43, 76].map((x) => <g key={x}><rect x={x} y="42" width="12" height="3" className="rc" /><rect x={x} y="49" width="26" height="9" rx="1.5" className="cc" /></g>)}</>,
}
