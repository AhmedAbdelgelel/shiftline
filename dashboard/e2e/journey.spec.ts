import {test,expect} from '@playwright/test';

const employee='employee@waqt.example.com',manager='manager@waqt.example.com';
test('employee clocks in from Expo then manager reviews and exports on tablet',async({browser,page})=>{
 const password=process.env.WAQT_E2E_PASSWORD;
 if(!password)throw new Error('Set WAQT_E2E_PASSWORD to the seed password in a clean test project');
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const phone=await mobile.newPage();
 try{
  await phone.goto(process.env.WAQT_MOBILE_URL??'http://localhost:8081');
  await phone.getByTestId('email').fill(employee);await phone.getByTestId('password').fill(password);
  await phone.getByTestId('auth-submit').click();
  await phone.getByTestId('clock-in').click();
  await phone.getByTestId('break-start').click();
  await phone.getByTestId('break-end').click();
  await phone.getByTestId('clock-out').click();
  await phone.getByTestId('clock-confirm').click();
  await expect(phone.getByText(/Clocked out and submitted for review/)).toBeVisible();

  await page.setViewportSize({width:820,height:1180});
  await page.goto('/');
  await page.getByRole('textbox',{name:'Email'}).fill(manager);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Sign In'}).click();
  await expect(page.getByRole('heading',{name:'Daily Attendance'})).toBeVisible();
  const row=page.getByRole('row').filter({hasText:'Ahmed Mohamed'}).filter({hasText:'Pending Review'}).first();
  await row.getByRole('button',{name:'Details'}).click();
  await page.getByRole('button',{name:'Approve Entry',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Entry approved'})).toBeVisible();
  await phone.getByTestId('tab-2').click();
  await expect(phone.getByText('Approved',{exact:true}).first()).toBeVisible();
  await page.getByRole('button',{name:'Reports',exact:false}).first().click();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export CSV'}).click();
  expect((await download).suggestedFilename()).toMatch(/^shiftline-attendance-week-\d{4}-\d\d-\d\d_to_\d{4}-\d\d-\d\d\.csv$/);
 }finally{await mobile.close()}
});
