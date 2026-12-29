// The official light pill is a 360 × 80 image displayed at 2× density.
// Its 20px gradient G begins at (12,10). Use that same unscaled artwork
// on white with localized button text. See google-sign-in.txt for attribution.
export function googleButton(de){
 if(!de)return '<img alt="Sign in with Google" src="/make/google-sign-in.png" width="180" height="40">'
 return '<span lang="de" style="display:inline-flex;align-items:center;gap:10px;height:40px;box-sizing:border-box;padding:0 12px;border:1px solid #747775;border-radius:20px;background:#fff;color:#1f1f1f;font:500 14px/20px Google Sans,Roboto,Arial,sans-serif;white-space:nowrap">'+
  '<span aria-hidden="true" style="display:block;width:20px;height:20px;background:url(/make/google-sign-in.png) -12px -10px / 180px 40px no-repeat"></span>Mit Google anmelden</span>'
}
