import { useEffect, useRef } from "react";

// Sample the equirectangular relief at the inverse orthographic projection.
// The canvas uses the same centre and radius as the SVG markers.
const vertexSource = `attribute vec2 position;
varying vec2 view;
void main(){view=position;gl_Position=vec4(position,0.,1.);}`;
const fragmentSource = `precision highp float;
varying vec2 view;
uniform vec2 centre;
uniform float zoom;
uniform sampler2D relief;
const float pi=3.14159265359;
void main(){
  vec2 normal=vec2(view.x*450.,view.y*320.-5.)/(270.*zoom);
  float radius2=dot(normal,normal);
  if(radius2>=1.)discard;
  float z=sqrt(1.-radius2);
  float c=cos(centre.y),s=sin(centre.y);
  float lat=asin(normal.y*c+z*s);
  float lon=centre.x+atan(normal.x,z*c-normal.y*s);
  vec2 uv=vec2(fract(.5+lon/(2.*pi)),.5-lat/pi);
  vec3 surface=texture2D(relief,uv).rgb;
  float light=dot(vec3(normal,z),normalize(vec3(-.6,.6,.8)));
  vec3 color=surface*(.42+.64*max(0.,light));
  color+=vec3(.39,.57,.60)*pow(1.-z,5.)*.36;
  gl_FragColor=vec4(color,1.);
}`;

export function Relief({
  center,
  zoom,
}: {
  center: [number, number];
  zoom: number;
}) {
  const element = useRef<HTMLCanvasElement>(null);
  const position = useRef({ center, zoom });
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    const canvas = element.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      powerPreference: "low-power",
    });
    if (!gl) return;
    function compile(type: number, source: string) {
      const shader = gl!.createShader(type)!;
      gl!.shaderSource(shader, source);
      gl!.compileShader(shader);
      return shader;
    }
    const vertex = compile(gl.VERTEX_SHADER, vertexSource),
      fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram()!;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const attr = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const centreLocation = gl.getUniformLocation(program, "centre"),
      zoomLocation = gl.getUniformLocation(program, "zoom");
    const bitmap = new Image();
    bitmap.onload = () => {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bitmap);
      redraw.current = () => {
        const { center, zoom } = position.current;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(
          centreLocation,
          (center[0] * Math.PI) / 180,
          (center[1] * Math.PI) / 180,
        );
        gl.uniform1f(zoomLocation, zoom);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      redraw.current();
    };
    bitmap.src = "/media/earth-relief.webp";
    return () => {
      bitmap.onload = null;
      redraw.current = () => {};
      gl.deleteBuffer(buffer);
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
    };
  }, []);
  useEffect(() => {
    position.current = { center, zoom };
    redraw.current();
  }, [center, zoom]);
  return (
    <foreignObject x="0" y="0" width="900" height="640" pointerEvents="none">
      <canvas ref={element} width="900" height="640" aria-hidden="true" />
    </foreignObject>
  );
}
