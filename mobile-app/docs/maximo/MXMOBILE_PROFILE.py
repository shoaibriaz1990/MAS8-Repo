# Automation script: MXMOBILE_PROFILE
# Returns the calling user's default site and the sites they are authorized for.
# Used by Maximo Mobile's site picker: POST /maximo/api/script/MXMOBILE_PROFILE?lean=1
#
# Install (Manage > Automation Scripts):
#   Select Action > Create > Script   (no launch point)
#   Script: MXMOBILE_PROFILE   Language: python (Jython)   Allow Invoking Script Functions: off
# Paste this file as the source and save. Nothing else is needed.
#
# The script runs as the user whose API key calls it, so it only ever returns
# that user's own sites. It reads data and changes nothing.

from psdi.server import MXServer
from com.ibm.json.java import JSONObject, JSONArray

server = MXServer.getMXServer()
ui = request.getUserInfo()
profile = server.lookup("SECURITY").getProfile(ui)

result = JSONObject()
result.put("userid", ui.getUserName())
result.put("defsite", profile.getDefaultSite() or "")
result.put("deforg", profile.getDefaultOrg() or "")

sites = JSONArray()
sitesString = profile.getSitesString()   # e.g. 'BEDFORD','NASHUA'
if sitesString:
    siteSet = server.getMboSet("SITE", ui)
    try:
        siteSet.setWhere("siteid in (" + sitesString + ") and active = 1")
        siteSet.setOrderBy("siteid")
        site = siteSet.moveFirst()
        while site is not None:
            o = JSONObject()
            o.put("siteid", site.getString("SITEID"))
            o.put("description", site.getString("DESCRIPTION"))
            o.put("orgid", site.getString("ORGID"))
            sites.add(o)
            site = siteSet.moveNext()
    finally:
        siteSet.close()
result.put("sites", sites)

responseBody = result.serialize(True)
