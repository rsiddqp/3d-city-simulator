#include <bits/stdc++.h>
using namespace std;
struct V{float x,y,z;};
struct T{float u,v;};
int main(){
 vector<V> vs(1);vector<T> ts(1); char line[1024];int m=0;V v[3]; T t[3];
 while(fgets(line,1024,stdin)){
 char *p=line+2;
 if(line[0]=='v'&&line[1]==' '){double x=strtod(p,&p)-321000,y=strtod(p,&p)-5812400,z=strtod(p,&p);vs.push_back({float(x),float(y),float(z)});}
 if(line[0]=='v'&&line[1]=='t'){float u=strtof(p,&p),w=strtof(p,&p);ts.push_back({u,w});}
 if(line[0]=='u'){int x=0,y=0; sscanf(line,"usemtl material_%d_%d",&x,&y);m=x*1000+y;}
 if(line[0]=='f'){
 for(int i=0;i<3;i++){int a=strtol(p,&p,10),b=strtol(p+1,&p,10);strtol(p+1,&p,10);v[i]=vs.at(a);t[i]=ts.at(b);}
 if(v[0].y<125&&v[0].y> -134&&v[0].x<280&&v[0].x> -220){fwrite(v,12,3,stdout);fwrite(t,8,3,stdout);fwrite(&m,4,1,stdout);}
 }
 }
}
