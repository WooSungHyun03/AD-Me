import {test,expect} from '@playwright/test';
import {localAccount,localSession,installSession} from '../support/local-session';
import {channels,routeYoutubeImages} from './support/youtube';

test('saved channel cards show the matching channel and unsave immediately with a persistent empty state',async({page,baseURL},info)=>{
 const a=await localAccount('brand','saved-cards');
 try{
  await routeYoutubeImages(page);
  await installSession(page,baseURL!,await localSession(a));
  await page.goto('/creators/youtube/'+channels[0].id);
  await page.getByRole('button',{name:'관심 채널 저장',exact:true}).click();
  await expect(page.getByRole('button',{name:'저장됨',exact:true})).toBeVisible();
  await page.goto('/dashboard#workspace-saved');
  const card=page.getByTestId('saved-creator-card');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(channels[0].name);
  await expect(card.getByRole('link',{name:'채널 상세 보기'})).toHaveAttribute('href','/creators/youtube/'+channels[0].id);
  await page.screenshot({path:`output/reconstruction-20261130/after-saved-${info.project.name}.png`,fullPage:true});
  await card.getByRole('button',{name:'저장 해제',exact:true}).click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('saved-creators').getByRole('link',{name:'크리에이터 탐색하기'})).toBeVisible();
  await page.reload();await expect(card).toHaveCount(0);
 }finally{await a.admin.auth.admin.deleteUser(a.id);}
});
