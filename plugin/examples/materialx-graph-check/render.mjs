// Runs each generated ESSL shader pair in headless Chromium and saves raw float pixels. Knows nothing of the expected values.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const dir = process.argv[2];
const { size, jobs } = JSON.parse(readFileSync(`${dir}/jobs.json`, "utf8"));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage();
  const results = await page.evaluate(
    ({ size, jobs }) => {
      const gl = new OffscreenCanvas(size, size).getContext("webgl2");
      if (!gl || !gl.getExtension("EXT_color_buffer_float")) throw new Error("no WebGL2 float render target");
      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        return { shader, log: gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? "" : gl.getShaderInfoLog(shader) || "failed" };
      };
      const target = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, size, size);
      gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
      gl.viewport(0, 0, size, size);
      const setters = {
        float: (at, v) => gl.uniform1f(at, v[0]),
        integer: (at, v) => gl.uniform1i(at, v[0]),
        boolean: (at, v) => gl.uniform1i(at, v[0]),
        vector2: (at, v) => gl.uniform2fv(at, v),
        vector3: (at, v) => gl.uniform3fv(at, v),
        color3: (at, v) => gl.uniform3fv(at, v),
      };
      const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      const out = {};
      for (const job of jobs) {
        const vertex = compile(gl.VERTEX_SHADER, job.vertex);
        const pixel = compile(gl.FRAGMENT_SHADER, job.pixel);
        const program = gl.createProgram();
        gl.attachShader(program, vertex.shader);
        gl.attachShader(program, pixel.shader);
        gl.linkProgram(program);
        const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
        const entry = { linked, log: [vertex.log, pixel.log, linked ? "" : gl.getProgramInfoLog(program)].join("\n").trim() };
        out[job.name] = entry;
        if (!linked || !job.draw) continue;
        gl.useProgram(program);
        for (const name of ["u_worldMatrix", "u_viewProjectionMatrix"]) {
          gl.uniformMatrix4fv(gl.getUniformLocation(program, name), false, identity);
        }
        for (const { name, type, value } of job.uniforms) {
          const at = gl.getUniformLocation(program, name);
          if (type === "filename") {
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(job.texels));
            for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.NEAREST);
            gl.uniform1i(at, 1);
          } else if (setters[type]) setters[type](at, value);
          else throw new Error(`${job.name}: no setter for ${type} ${name}`);
        }
        // Two triangles over the target; the texture coordinate runs 0 to 1 from the first pixel row.
        const attribute = (name, width, data) => {
          const at = gl.getAttribLocation(program, name);
          if (at < 0) return;
          gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
          gl.enableVertexAttribArray(at);
          gl.vertexAttribPointer(at, width, gl.FLOAT, false, 0, 0);
        };
        attribute("i_position", 3, [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]);
        attribute("i_texcoord_0", 2, [0, 0, 1, 0, 0, 1, 1, 1]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const pixels = new Float32Array(size * size * 4);
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, pixels);
        entry.error = gl.getError();
        entry.pixels = Array.from(pixels);
      }
      return out;
    },
    { size, jobs },
  );
  writeFileSync(`${dir}/pixels.json`, JSON.stringify({ chromium: browser.version(), results }));
} finally {
  await browser.close();
}
