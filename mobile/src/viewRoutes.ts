export const deniedMessage="User not found or you don't have access";
export function canView(role:string|undefined,admin:boolean){
 return role==='SUPER_ADMIN'||(!admin&&role==='ADMIN');
}
export function dashboardRoute(id:string,admin=false){
 return {pathname:admin?'/admins/[id]' as const:'/users/[id]' as const,params:{id}};
}
export function dashboardName(user:{first_name:string;last_name:string}){
 return [user.first_name,user.last_name].filter(Boolean).join(' ');
}
