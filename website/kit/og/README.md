# Site share image (og:image)

`og-image.html` renders `website/src/og-image.jpg`, the 1200x630 preview shown when bambinobaby.xyz is shared. The phone shows a real app screenshot (`ivy-card.png`) from the E2E run's `card-share-image` flow (`.maestro/screenshots/card-share-image.yml`; change `NAME` there for another card). George approved this version on 2026-12-13.

To re-render after changing the copy or the screenshot:

```bash
node -e "const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:630}});await p.goto('file://'+process.cwd()+'/website/kit/og/og-image.html');await p.waitForTimeout(500);await p.screenshot({path:'website/src/og-image.jpg',type:'jpeg',quality:90});await b.close()})()"
```
