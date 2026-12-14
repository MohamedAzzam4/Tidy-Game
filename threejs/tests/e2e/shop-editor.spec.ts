import { expect, test } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { ShopLayout } from '../../src/three/shop-layout';

const layoutFile = resolve('src/three/shop-layout.json');
test('local editor saves, rejects stale data, and opens the shop in either stock mode', async ({page,request}, info)=>{
  test.skip(info.project.name!=='1280x800','one editor run');
  const original=await readFile(layoutFile,'utf8');
  const endpoint='/__dev/shop-layout';
  const version=await (await request.get(endpoint)).json() as {layout:ShopLayout;revision:string};
  const headers={origin:'http://localhost:3100','content-type':'application/json','if-match':version.revision};
  try {
    expect((await request.post(endpoint,{headers:{...headers,origin:'https://example.test'},data:version.layout})).status()).toBe(403);
    expect((await request.post(endpoint,{headers,data:{version:1}})).status()).toBe(422);
    expect(await readFile(layoutFile,'utf8')).toBe(original);
    await page.goto('/editor.html');
    const cabinet=page.locator('[data-item="cab:transparent"]');
    await cabinet.click();
    const capacity = page.locator('#inspector').getByText(/tape slots ·/);
    await expect(capacity).toBeVisible();
    const originalCapacity = await capacity.innerText();
    await expect(page.getByText('wall-clock · planned',{exact:true})).toBeVisible();
    // P01b: the rotation is asserted from whatever facing the cabinet has now,
    // against the map's compass order (right, down, left, up) - the old fixture
    // hard-coded "+z" and only held while this cabinet faced one particular way.
    const facingButton=page.getByRole('button',{name:/^Facing \S+ · rotate$/});
    const clockwise=['+x','+z','-x','-z'];
    const facingNow=async()=>{
      const text=(await facingButton.textContent()) ?? '';
      const match=text.match(/Facing (\S+) · rotate/);
      if(!match) throw new Error(`no facing in "${text}"`);
      return match[1];
    };
    const facingBefore=await facingNow();
    const facingAfter=clockwise[(clockwise.indexOf(facingBefore)+1)%4];
    await page.keyboard.press('r');
    await expect(page.getByRole('button',{name:`Facing ${facingAfter} · rotate`})).toBeVisible();
    await expect(capacity).toHaveText(originalCapacity);
    await page.getByRole('button',{name:'Undo',exact:true}).click();
    await expect(page.getByRole('button',{name:`Facing ${facingBefore} · rotate`})).toBeVisible();
    await expect(capacity).toHaveText(originalCapacity);
    await page.getByRole('button',{name:'Redo',exact:true}).click();
    await expect(page.getByRole('button',{name:`Facing ${facingAfter} · rotate`})).toBeVisible();
    await page.getByRole('button',{name:'Reset',exact:true}).click();
    await page.locator('[data-item="door"]').click();
    await page.getByLabel('centre',{exact:true}).fill('0.1');
    await page.getByLabel('centre',{exact:true}).press('Tab');
    await mkdir('/downloads/shop-editor',{recursive:true});
    await page.screenshot({path:'/downloads/shop-editor/editor.png'});
    await page.getByRole('button',{name:'Save and Open 3D Preview'}).click();
    await expect(page).toHaveURL(/\?shop=1&layoutPreview=1$/);
    // P01b: saving the layout is a change to an imported JSON, so Vite restarts
    // its server and the navigation that triggered the save can land while the
    // port is closed. Reload until the preview actually answers, then assert.
    await expect.poll(async()=>{
      try{const response=await page.goto(page.url(),{waitUntil:'domcontentloaded'});return response?.status()??0;}catch{return 0;}
    },{timeout:30000}).toBe(200);
    // P01b: the note is checked against the saved layout and the scene's own
    // cabinet list, not against a count and a prop list frozen in the spec.
    const note=page.getByText(/Shop layout preview ·/).first();
    await expect(note).toBeVisible({timeout:18000});
    const noteText=(await note.textContent()) ?? '';
    const active=await page.evaluate(()=>(window as unknown as {__SHOP__:{cabinets():Array<{id:string;active:boolean}>}}).__SHOP__.cabinets().filter(c=>c.active).map(c=>c.id));
    expect(active).toContain('standard');
    expect(active).toContain('standard-2');
    expect(noteText).toContain(`${active.length} active cabinets`);
    const savedLayout=JSON.parse(await readFile(layoutFile,'utf8')) as ShopLayout;
    const plannedIds=savedLayout.props.filter((item)=>item.planned).map((item)=>item.id);
    if(plannedIds.length>0)expect(noteText).toContain(`Planned, not rendered: ${plannedIds.join(', ')}`);
    const eye=()=>page.evaluate(()=>(window as unknown as {__SHOP__:{eye():{x:number,y:number,z:number}}}).__SHOP__.eye());
    const before=await eye();
    await page.keyboard.down('w');
    // The software renderer runs at about 1.5 s a frame here, so poll frames.
    await expect.poll(async()=>{const e=await eye();return Math.hypot(e.x-before.x,e.z-before.z);},{timeout:20000}).toBeGreaterThan(0.3);
    await page.keyboard.up('w');
    await page.keyboard.press('2');
    await expect.poll(async()=>{const e=await eye();return [e.x,e.z].map(v=>Math.round(v*100)/100).join(',');},{timeout:20000}).toBe('1.5,2.2');
    expect(JSON.parse(await readFile(layoutFile,'utf8')).room.door.centre).toBe(.1);
    expect((await request.post(endpoint,{headers,data:version.layout})).status()).toBe(409);
    await page.goto('/editor.html');
    await page.getByLabel('Preview cabinets').selectOption('all');
    await page.getByRole('button',{name:'Save and Open 3D Preview'}).click();
    await expect(page).toHaveURL(/\?shop=1&layoutPreview=1&formats=all$/);
    await expect.poll(async()=>{
      try{const response=await page.goto(page.url(),{waitUntil:'domcontentloaded'});return response?.status()??0;}catch{return 0;}
    },{timeout:30000}).toBe(200);
    await expect(page.getByText(new RegExp(`${savedLayout.cabinets.length} active cabinets`))).toBeVisible({timeout:18000});
  } finally {
    if(await readFile(layoutFile,'utf8')!==original)await writeFile(layoutFile,original);
  }
});

/**
 * P01c: a scatter zone that belongs to a support.
 *
 * The proof is the file the editor itself writes: turn the table, and the zone
 * turns with it and is saved as an offset in the table's own frame; turn the
 * table back, and the zone lands where it started, within a millimetre.
 */
test('a zone on a table follows the table, and the save writes it attached', async ({ page, request }) => {
  test.skip(test.info().project.name !== '1280x800', 'one editor run');
  const original = await readFile(layoutFile, 'utf8');
  const turn = (x: number, z: number, degrees: number) => {
    const a = (degrees * Math.PI) / 180;
    return { x: x * Math.cos(a) - z * Math.sin(a), z: x * Math.sin(a) + z * Math.cos(a) };
  };
  /** The zone's centre in room metres, read the way the layout says it is stored. */
  const worldCentre = (layout: ShopLayout, zoneId: string) => {
    const zone = layout.scatterSurfaces.find((one) => one.id === zoneId)!;
    const host = layout.props.find((prop) => prop.id === zone.support)!;
    if (zone.space !== 'support') return { x: zone.position[0], z: zone.position[2] };
    const offset = turn(zone.position[0], zone.position[2], host.rotation);
    return { x: host.position[0] + offset.x, z: host.position[2] + offset.z };
  };
  /** The zone's corners in room metres: what "it turned with the table" means. */
  const worldCorners = (layout: ShopLayout, zoneId: string) => {
    const zone = layout.scatterSurfaces.find((one) => one.id === zoneId)!;
    const host = layout.props.find((prop) => prop.id === zone.support)!;
    const centre = worldCentre(layout, zoneId);
    const yaw = (zone.space === 'support' ? host.rotation : 0) + (zone.yawDeg ?? 0);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => {
      const local = turn((sx * zone.size[0]) / 2, (sz * zone.size[1]) / 2, yaw);
      return { x: centre.x + local.x, z: centre.z + local.z };
    });
  };
  try {
    const before = (await (await request.get('/__dev/shop-layout')).json()).layout as ShopLayout;
    const start = worldCentre(before, 'table-1');
    const startCorners = worldCorners(before, 'table-1');

    await page.goto('/editor.html');
    await page.locator('[data-item="prop:table-1"]').click();
    const rotation = page.getByLabel('Rotation (degrees)', { exact: true });
    await rotation.fill('90');
    await rotation.press('Tab');

    await expect(page.locator('[data-item="scatter:table-1"]')).toHaveAttribute('transform', /rotate\(-90 /);

    await page.getByRole('button', { name: 'Save and Open 3D Preview' }).click();
    // The save rewrites an imported JSON, so Vite restarts its server and the
    // navigation can take a few seconds to land.
    await expect(page).toHaveURL(/\?shop=1&layoutPreview=1$/, { timeout: 30000 });
    await expect.poll(async () => {
      try {
        const response = await page.goto(page.url(), { waitUntil: 'domcontentloaded' });
        return response?.status() ?? 0;
      } catch {
        return 0;
      }
    }, { timeout: 30000 }).toBe(200);

    const turned = JSON.parse(await readFile(layoutFile, 'utf8')) as ShopLayout;
    const zone = turned.scatterSurfaces.find((one) => one.id === 'table-1')!;
    expect(zone.space).toBe('support');
    expect(Math.abs(zone.position[1])).toBeLessThan(0.001);
    expect(turned.props.find((prop) => prop.id === 'table-1')!.rotation).toBe(90);
    // The zone is centred on the table, so its centre is unchanged; what proves
    // it turned with the table is that its corners did, by a real distance.
    const turnedCorners = worldCorners(turned, 'table-1');
    expect(Math.hypot(turnedCorners[0].x - startCorners[0].x, turnedCorners[0].z - startCorners[0].z)).toBeGreaterThan(0.05);

    await page.goto('/editor.html');
    await page.locator('[data-item="prop:table-1"]').click();
    const again = page.getByLabel('Rotation (degrees)', { exact: true });
    await again.fill('0');
    await again.press('Tab');
    await page.getByRole('button', { name: 'Save and Open 3D Preview' }).click();
    await expect(page).toHaveURL(/\?shop=1&layoutPreview=1$/, { timeout: 30000 });
    await expect.poll(async () => {
      try {
        const response = await page.goto(page.url(), { waitUntil: 'domcontentloaded' });
        return response?.status() ?? 0;
      } catch {
        return 0;
      }
    }, { timeout: 30000 }).toBe(200);
    const back = JSON.parse(await readFile(layoutFile, 'utf8')) as ShopLayout;
    const home = worldCentre(back, 'table-1');
    expect(Math.hypot(home.x - start.x, home.z - start.z)).toBeLessThan(0.001);
  } finally {
    if ((await readFile(layoutFile, 'utf8')) !== original) await writeFile(layoutFile, original);
  }
});

/**
 * P01c: the write endpoint refuses everything it should, and every refusal
 * leaves the file byte-identical. No browser needed - these are the contract.
 */
test('the layout endpoint rejects bad writes without touching the file', async ({ request }) => {
  const endpoint = '/__dev/shop-layout';
  const original = await readFile(layoutFile, 'utf8');
  const current = await (await request.get(endpoint)).json() as { layout: ShopLayout; revision: string };
  const good = {
    origin: 'http://localhost:3100',
    'content-type': 'application/json',
    'if-match': current.revision,
  };

  expect((await request.post(endpoint, { headers: { ...good, origin: 'https://example.test' }, data: current.layout })).status()).toBe(403);
  expect((await request.post(endpoint, { headers: { ...good, 'content-type': 'text/plain' }, data: current.layout })).status()).toBe(403);
  expect((await request.post(endpoint, { headers: { origin: good.origin, 'content-type': 'application/json' }, data: current.layout })).status()).toBe(428);
  expect((await request.post(endpoint, { headers: good, data: 'x'.repeat(140 * 1024) })).status()).toBe(413);
  expect((await request.post(endpoint, { headers: good, data: { version: 1 } })).status()).toBe(422);
  expect((await request.post(endpoint, { headers: { ...good, 'if-match': '"stale"' }, data: current.layout })).status()).toBe(409);

  expect(await readFile(layoutFile, 'utf8')).toBe(original);
});
