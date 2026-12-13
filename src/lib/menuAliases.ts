/** Only normalize navigation, never authorize the destination. */
export function normalizeMenu(params: URLSearchParams):string {
 const tab=params.get('tab')??'command';
 const aliases:Record<string,[string,string,string]>={camions:['logistique_avancee','logi','vehicles'],depotage_compartiment:['depotage','reception','pending'],b2b:['clients','client_section','b2b'],proforma:['commandes','commerce','proformas'],suite_pro:['rapports','report_section','pro']};
 const alias=aliases[tab];if(!alias)return tab;params.set('tab',alias[0]);params.set(alias[1],alias[2]);return alias[0];
}
