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
    await page.keyboard.press('r');
    await expect(page.getByRole('button',{name:'Facing +z · rotate'})).toBeVisible();
    await expect(capacity).toHaveText(originalCapacity);
    await page.getByRole('button',{name:'Undo',exact:true}).click();
    await expect(capacity).toHaveText(originalCapacity);
    await page.getByRole('button',{name:'Redo',exact:true}).click();
    await expect(page.getByRole('button',{name:'Facing +z · rotate'})).toBeVisible();
    await page.getByRole('button',{name:'Reset',exact:true}).click();
    await page.locator('[data-item="door"]').click();
    await page.getByLabel('centre',{exact:true}).fill('0.1');
    await page.getByLabel('centre',{exact:true}).press('Tab');
    await mkdir('/downloads/shop-editor',{recursive:true});
    await page.screenshot({path:'/downloads/shop-editor/editor.png'});
    await page.getByRole('button',{name:'Save and Open 3D Preview'}).click();
    await expect(page).toHaveURL(/\?shop=1&layoutPreview=1$/);
    await expect(page.getByText(/3 active cabinets.*Planned, not rendered: wall-clock, pegboard, cart, tray-2/)).toBeVisible({timeout:18000});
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
    await expect(page.getByText(/5 active cabinets.*Planned, not rendered/)).toBeVisible({timeout:18000});
  } finally {
    if(await readFile(layoutFile,'utf8')!==original)await writeFile(layoutFile,original);
  }
});
