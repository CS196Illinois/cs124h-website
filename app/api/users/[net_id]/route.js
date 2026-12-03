import { NextResponse, after } from "next/server";
import { supabaseServer } from "../../../../lib/supabaseServer";
import { table } from "../../../../lib/tables";
import { syncSheetAccessForRole } from "../../../../lib/sheetAccess";
import { parseGroupNumber } from "../../../../lib/fieldRules";
import { WEB_TEAM_ROLE_IDS } from "../../../../lib/roles";
import { forbidden, serverError, signInRequired } from "../../../../lib/apiResponses";
import { getSessionUser } from "../../../../lib/session";

const FULL_USER_ACCESS = ["course_lead", "web_dev"];
const WEB_TEAM_ROLES   = WEB_TEAM_ROLE_IDS;
const HEAD_PM_ROLES    = ["PM", "STUDENT"];

export async function PATCH(request, { params }) {
  const { role: userRole, netID: callerNetId } = await getSessionUser();

  if (!userRole || userRole === "error" || userRole === "student") {
    return signInRequired();
  }

  const { net_id } = await params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Please provide the changes to save." }, { status: 400 });
  const updates = {};

  if (body.name !== undefined) {
    if (body.name != null && typeof body.name !== "string") return NextResponse.json({ error: "Please enter the name as text." }, { status: 400 });
    updates.name = body.name?.trim() || null;
  }
  if (body.group_number !== undefined) {
    const group = parseGroupNumber(body.group_number);
    if (group.error) return NextResponse.json({ error: group.error }, { status: 400 });
    updates.group_number = group.value;
  }

  if (body.role !== undefined) {
    if (!FULL_USER_ACCESS.includes(userRole) && userRole !== "lead_web_dev") {
      return NextResponse.json({ error: "You do not have permission to change this person’s role." }, { status: 403 });
    }
    if (userRole === "lead_web_dev" && !WEB_TEAM_ROLES.includes(body.role)) {
      return NextResponse.json({ error: "Lead Web Devs can only assign WEB or LEAD_WEB roles" }, { status: 403 });
    }
    updates.role = body.role;
  }

  // Scope checks: lead_web_dev and head_pm can only edit their own team members
  if (userRole === "lead_web_dev" || userRole === "head_pm") {
    const allowed = userRole === "lead_web_dev" ? WEB_TEAM_ROLES : HEAD_PM_ROLES;
    const { data: target } = await supabaseServer.from(table("users")).select("*").eq("net_id", net_id).maybeSingle();
    if (!target || !allowed.includes(target.role)) {
      return NextResponse.json({ error: "You do not have permission to edit this person." }, { status: 403 });
    }
    // head_pm cannot change roles
    if (userRole === "head_pm" && body.role !== undefined) {
      return NextResponse.json({ error: "Head PMs cannot change user roles" }, { status: 403 });
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Please provide at least one field to change." }, { status: 400 });
  }

  const { data, error } = await supabaseServer
    .from(table("users"))
    .update(updates)
    .eq("net_id", net_id)
    .select()
    .single();

  if (error) return serverError();

  // Keep the shared attendance sheet's access list in sync with the roster -
  // grants course_lead/head_pm/lead_web_dev, revokes everyone else. Fire and
  // forget: a slow/failed Drive API call should never hold up the People UI.
  if (updates.role !== undefined) {
    after(() => syncSheetAccessForRole(net_id, updates.role).catch((e) => console.error(`sheet access sync failed for ${net_id}:`, e.message)));
  }

  return NextResponse.json(data);
}

export async function DELETE(request, { params }) {
  const { role: userRole, netID: callerNetId } = await getSessionUser();

  const canDelete = FULL_USER_ACCESS.includes(userRole) || userRole === "lead_web_dev" || userRole === "head_pm";
  if (!canDelete) {
    return forbidden();
  }

  const { net_id } = await params;
  if (userRole === "lead_web_dev" || userRole === "head_pm") {
    const allowed = userRole === "lead_web_dev" ? WEB_TEAM_ROLES : HEAD_PM_ROLES;
    const { data: target } = await supabaseServer.from(table("users")).select("*").eq("net_id", net_id).maybeSingle();
    if (!target || !allowed.includes(target.role)) {
      return NextResponse.json({ error: "You do not have permission to remove this person." }, { status: 403 });
    }
  }

  const { error } = await supabaseServer
    .from(table("users"))
    .delete()
    .eq("net_id", net_id);

  if (error) return serverError();

  // A deleted user is gone from the roster entirely - revoke sheet access
  // the same as any other role change away from a privileged role.
  after(() => syncSheetAccessForRole(net_id, null).catch((e) => console.error(`sheet access revoke failed for ${net_id}:`, e.message)));

  return NextResponse.json({ success: true });
}
