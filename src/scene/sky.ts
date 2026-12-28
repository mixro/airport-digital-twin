import * as THREE from 'three';
import { sunElevation, type WeatherState } from '@/engine/systems/weather';
import { localHour } from '@/engine/time';

const c = (h: string) => new THREE.Color(h);
const DAY = { top: c('#3f78b5'), low: c('#b9d3e4') }, DUSK = { top: c('#38466e'), low: c('#e79a62') }, NIGHT = { top: c('#070b17'), low: c('#141d30') }, GREY = { top: c('#8b979f'), low: c('#b4bdc1') };

/** Sky dome, sun, fog, rain and lightning. All values come from the simulated time and weather. */
export class Sky {
  readonly dome: THREE.Mesh;
  readonly sun = new THREE.DirectionalLight('#fff', 3);
  readonly hemi = new THREE.HemisphereLight('#cfe2f0', '#7b7f68', 1);
  readonly rain: THREE.LineSegments;
  readonly fog = new THREE.Fog('#b9d3e4', 100, 9000);
  readonly dir = new THREE.Vector3();
  day = 1;
  private flash = 0;
  private mat: THREE.ShaderMaterial;
  private low = new THREE.Color(); private top = new THREE.Color();
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { uTop: { value: c('#000') }, uLow: { value: c('#000') }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: c('#fff') }, uCloud: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uHaze: { value: 0 } },
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position * 100.0, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: `uniform vec3 uTop,uLow,uSun,uSunCol; uniform float uCloud,uTime,uNight,uHaze; varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<4;i++){ s+=a*n(p); p=p*2.03+7.1; a*=0.5; } return s; }
        void main(){ vec3 d=normalize(vD); float e=max(d.y,0.0); vec3 col=mix(uLow,uTop,pow(e,0.55)); 
          float s=max(dot(d,uSun),0.0); col+=uSunCol*(pow(s,900.0)*6.0+pow(s,24.0)*0.22+pow(s,5.0)*0.10)*(1.0-uCloud*0.9);
          if(d.y>0.02){ vec2 q=d.xz/(d.y+0.12)*1.3+uTime*vec2(0.0006,0.0002); float f=smoothstep(0.78-uCloud*0.62,0.95-uCloud*0.3,fbm(q)+0.18*fbm(q*3.1)); vec3 cc=mix(uLow*1.08,uTop,0.25)+uSunCol*0.12*(1.0-uCloud); col=mix(col,cc,f*smoothstep(0.02,0.22,d.y)*0.9);
            if(uNight>0.05){ vec2 g=floor(d.xz/(d.y+0.4)*260.0); float st=step(0.9975,h(g)); col+=vec3(st)*uNight*0.7*(1.0-uCloud)*smoothstep(0.05,0.3,d.y); } }
          col=mix(col,uLow,max(uHaze,smoothstep(0.12,0.0,d.y)*0.6)); gl_FragColor=vec4(col,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), this.mat);
    this.dome.frustumCulled = false; this.dome.renderOrder = -100;
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    const N = 5000, p = new Float32Array(N * 6), k = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const h = (a: number) => { const s = Math.sin(i * 12.9898 + a) * 43758.5453; return s - Math.floor(s); }; const x = (h(1) - 0.5) * 80, y = h(2) * 40, z = (h(3) - 0.5) * 80; p.set([x, y, z, x, y + 0.7, z], i * 6); k[i * 2] = k[i * 2 + 1] = i / N; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uAmt: { value: 0 }, uWind: { value: new THREE.Vector2() }, uC: { value: c('#cdd8de') } },
      vertexShader: `uniform float uT; uniform vec2 uWind; attribute float k; varying float vK; void main(){ vK=k; vec3 p=position; p.y=mod(p.y-uT*22.0-cameraPosition.y,40.0)-14.0; p.x=mod(p.x+uT*uWind.x-cameraPosition.x+40.0,80.0)-40.0; p.z=mod(p.z+uT*uWind.y-cameraPosition.z+40.0,80.0)-40.0; gl_Position=projectionMatrix*viewMatrix*vec4(p+cameraPosition,1.0); }`,
      fragmentShader: `uniform float uAmt; uniform vec3 uC; varying float vK; void main(){ if(vK>uAmt) discard; gl_FragColor=vec4(uC,0.32); }`,
    }));
    this.rain.frustumCulled = false; this.rain.visible = false; this.rain.renderOrder = 40;
  }
  update(t: number, w: WeatherState, inside: boolean, still: boolean) {
    const el = sunElevation(t), h = ((localHour(t) - 12.5) / 24) * 2 * Math.PI;
    const e = (Math.max(el, -10) * Math.PI) / 180;
    this.dir.set(-Math.sin(h) * Math.cos(e), Math.sin(e), 0.28 * Math.cos(e)).normalize(); // sunrise is in the east
    const day = THREE.MathUtils.smoothstep(el, -7, 12), dusk = Math.exp(-((el - 1) ** 2) / 50) * (1 - Math.max(w.cloud, THREE.MathUtils.clamp(1 - w.vis / 4000, 0, 1)) * 0.9);
    this.day = day;
    const grey = THREE.MathUtils.clamp(Math.max(w.cloud * 1.1 - 0.15, 1 - w.vis / 3000), 0, 1);
    this.top.copy(NIGHT.top).lerp(DAY.top, day).lerp(DUSK.top, dusk * 0.7); this.low.copy(NIGHT.low).lerp(DAY.low, day).lerp(DUSK.low, dusk);
    const g1 = GREY.top.clone().multiplyScalar(0.06 + day * 0.9), g2 = GREY.low.clone().multiplyScalar(0.07 + day * 0.93);
    this.top.lerp(g1, grey); this.low.lerp(g2, grey);
    this.flash = still || !w.lightning ? 0 : Math.max(0, this.flash - 0.12); if (w.lightning && !still && Math.sin(performance.now() / 137) * Math.sin(performance.now() / 911) > 0.985) this.flash = 1;
    if (this.flash) { this.top.lerp(c('#dfe6ff'), this.flash * 0.5); this.low.lerp(c('#eef1ff'), this.flash * 0.5); }
    const u = this.mat.uniforms;
    u.uTop!.value.copy(this.top); u.uLow!.value.copy(this.low); u.uSun!.value.copy(this.dir); u.uCloud!.value = w.cloud; u.uTime!.value = t % 100000; u.uNight!.value = 1 - day;
    u.uHaze!.value = THREE.MathUtils.clamp(1 - w.vis / 4000, 0, 1);
    u.uSunCol!.value.set(dusk > 0.3 ? '#ffb070' : '#fff1d8').multiplyScalar(THREE.MathUtils.clamp((el + 3) / 6, 0, 1));
    this.sun.color.set('#fff2de').lerp(c('#ff9a55'), dusk * 0.8).lerp(c('#8fa8d8'), 1 - day);
    this.sun.intensity = (0.34 + 3.1 * day) * (1 - 0.85 * w.cloud) + this.flash * 2;
    this.hemi.intensity = 0.42 + day * (0.72 + w.cloud * 1.0) + this.flash; this.hemi.color.copy(this.top).lerp(c('#ffffff'), 0.55); this.hemi.groundColor.set('#77785f');
    // Fog distance follows the measured visibility: contrast falls to about 5% at that distance.
    this.fog.color.copy(this.low); this.fog.near = inside ? 400 : Math.min(w.vis * 0.04, 900); this.fog.far = Math.min(w.vis * 1.15, 11000);
    const rm = this.rain.material as THREE.ShaderMaterial;
    this.rain.visible = w.rain > 0.1 && !inside;
    rm.uniforms.uAmt!.value = Math.min(1, w.rain / 30); rm.uniforms.uT!.value = still ? 0 : (performance.now() / 1000) % 1000;
    const wr = ((w.windDir + 90) * Math.PI) / 180; rm.uniforms.uWind!.value.set(Math.cos(wr) * w.windKt * 0.3, Math.sin(wr) * w.windKt * 0.3); rm.uniforms.uC!.value.set('#cdd8de').multiplyScalar(0.25 + 0.75 * day);
  }
}
