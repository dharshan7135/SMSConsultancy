import "jsr:@supabase/functions-js@2";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { hashPassword, verifyPassword, signJwt, verifyJwt } from "./authCrypto.ts";
import { loadDbFromSupabase, syncChangesToSupabase, TABLE_ORDER } from "./supabaseDb.ts";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-smartmart-token",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function sanitizeDbForStaff(db: Record<string, any>) {
  const safeUsers = (db.users || []).map(({ passwordHash: _ph, password: _p, ...u }: any) => u);
  const safeCustomers = (db.customers || []).map(({ passwordHash: _ph, password: _p, ...c }: any) => c);
  return { ...db, users: safeUsers, customers: safeCustomers };
}

function buildStaffProfile(db: Record<string, any>, user: any) {
  const role = (db.roles || []).find((r: any) => r.id === user.roleId) || db.roles?.[0] || {
    name: "STAFF",
    displayName: "Staff",
    permissionCodes: [],
  };
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: role.name,
    roleDisplayName: role.displayName,
    permissions: [...(role.permissionCodes || [])],
    lastLoginAt: user.lastLoginAt,
  };
}

function sanitizeCustomer(cust: any) {
  const { passwordHash: _ph, password: _p, ...safe } = cust;
  return safe;
}

function nextId(arr: any[]) {
  return arr.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0) + 1;
}

const roundMoney = (val: number) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
const roundQty = (val: number) => Math.round((Number(val || 0) + Number.EPSILON) * 1000) / 1000;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
      Deno.env.get("SUPABASE_SECRET_KEY") ||
      "";
    const jwtSecret = Deno.env.get("AUTH_JWT_SECRET") || serviceRoleKey;

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ success: false, message: "Supabase environment not configured." }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const url = new URL(req.url);
    let path = url.pathname
      .replace(/^\/functions\/v1\/smartmart-api/, "")
      .replace(/^\/smartmart-api/, "");
    if (!path || !path.startsWith("/")) path = `/${path}`;

    const method = req.method.toUpperCase();

    if (method === "GET" && path === "/health") {
      return jsonResponse({ success: true, backend: "supabase-edge", project: "fjpvdllmsahnccmdlqch" });
    }

    let body: Record<string, any> = {};
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      const raw = await req.text();
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          body = {};
        }
      }
    }

    let rawToken = req.headers.get("x-smartmart-token") || "";
    if (!rawToken) {
      const authHeader = req.headers.get("authorization") || "";
      if (authHeader.startsWith("Bearer ")) {
        const candidate = authHeader.slice(7).trim();
        if (candidate && !candidate.startsWith("sb_publishable_") && candidate.split(".").length === 3) {
          rawToken = candidate;
        }
      }
    }

    const authPayload = rawToken ? await verifyJwt(rawToken, jwtSecret) : null;

    // Fast-path lightweight routes (avoid loading all 15 tables)
    if (method === "GET" && path === "/storefront/catalog") {
      const [
        { data: settingsRows, error: stErr },
        { data: prodRows, error: prErr },
        { data: batchRows, error: btErr },
      ] = await Promise.all([
        supabase
          .from("store_settings")
          .select("id, storeName, tagline, phone, address, operatingHours, deliveryFee, freeDeliveryThreshold, categories, brands, units")
          .limit(1),
        supabase
          .from("products")
          .select("id, name, sku, categoryId, brandId, unitId, sellingPrice, mrp, taxRate, imageUrl, isActive")
          .eq("isActive", true)
          .limit(5000),
        supabase
          .from("product_batches")
          .select("productId, status, expiryDate, availableQty, reservedQty")
          .eq("status", "ACTIVE")
          .limit(10000),
      ]);
      if (stErr) throw stErr;
      if (prErr) throw prErr;
      if (btErr) throw btErr;

      const settingsRow = settingsRows?.[0] || {};
      const activeCats = (settingsRow.categories || []).filter((c: any) => c.isActive !== false);
      const unitsMap = new Map((settingsRow.units || []).map((u: any) => [u.id, u]));
      const catsMap = new Map((settingsRow.categories || []).map((c: any) => [c.id, c]));
      const brandsMap = new Map((settingsRow.brands || []).map((b: any) => [b.id, b]));
      const now = new Date();

      const availByProd = new Map<number, number>();
      for (const b of batchRows || []) {
        if (b.expiryDate && new Date(b.expiryDate) <= now) continue;
        const pid = Number(b.productId);
        const qty = Math.max(0, Number(b.availableQty || 0) - Number(b.reservedQty || 0));
        availByProd.set(pid, (availByProd.get(pid) || 0) + qty);
      }

      const prods = (prodRows || []).map((p: any) => {
        const avail = roundQty(availByProd.get(Number(p.id)) || 0);
        return {
          id: p.id,
          name: p.name,
          sku: p.sku,
          categoryId: p.categoryId,
          brandId: p.brandId || null,
          category: catsMap.get(p.categoryId) || null,
          brand: p.brandId ? brandsMap.get(p.brandId) || null : null,
          unit: unitsMap.get(p.unitId) || null,
          sellingPrice: Number(p.sellingPrice),
          mrp: Number(p.mrp),
          taxRate: Number(p.taxRate || 0),
          imageUrl: p.imageUrl || null,
          availableStock: avail,
          inStock: avail > 0,
        };
      });

      return jsonResponse({
        success: true,
        data: {
          categories: activeCats,
          products: prods,
          store: {
            storeName: settingsRow.storeName,
            tagline: settingsRow.tagline,
            phone: settingsRow.phone,
            address: settingsRow.address,
            operatingHours: settingsRow.operatingHours,
            deliveryFee: Number(settingsRow.deliveryFee ?? 30),
            freeDeliveryThreshold: Number(settingsRow.freeDeliveryThreshold ?? 500),
          },
        },
      });
    }

    if (method === "POST" && path === "/auth/login") {
      const identifier = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const [{ data: settingsRows, error: stErr }, { data: userRows, error: uErr }, { data: maxAuditRows }, rolesTableRes] =
        await Promise.all([
          supabase.from("store_settings").select("id, roles").limit(1),
          supabase.from("users").select("*").limit(1000),
          supabase.from("activity_logs").select("id").eq("logType", "AUDIT").order("id", { ascending: false }).limit(1),
          supabase.from("roles").select("*").order("id", { ascending: true }).limit(100),
        ]);
      if (stErr) throw stErr;
      if (uErr) throw uErr;
      const roles =
        !rolesTableRes.error && Array.isArray(rolesTableRes.data) && rolesTableRes.data.length > 0
          ? rolesTableRes.data
          : settingsRows?.[0]?.roles || [];
      const user = (userRows || []).find(
        (u: any) =>
          String(u.email).toLowerCase() === identifier ||
          String(u.employeeCode || "").toLowerCase() === identifier
      );
      // TEMPORARY OWNER BYPASS: SUPER_ADMIN signs in with any password. Remove once reset.
      const ownerRole = (roles || []).find((r: any) => r.id === user?.roleId);
      const bypassOwner = Boolean(ownerRole?.name === "SUPER_ADMIN");
      const ok = user && (bypassOwner || (await verifyPassword(password, user.passwordHash || user.password)));
      if (!ok) {
        return jsonResponse({ success: false, message: "Invalid email or password." }, 401);
      }
      if (!user.isActive) {
        return jsonResponse({ success: false, message: "Staff account is deactivated." }, 403);
      }
      const nowIso = new Date().toISOString();
      const nextAuditId = (Number(maxAuditRows?.[0]?.id) || 0) + 1;
      await Promise.all([
        supabase.from("users").update({ lastLoginAt: nowIso }).eq("id", user.id),
        supabase.from("activity_logs").insert({
          uid: `AUDIT:${nextAuditId}`,
          id: nextAuditId,
          logType: "AUDIT",
          userId: user.id,
          action: "LOGIN",
          module: "AUTH",
          summary: `${user.fullName} signed in (Supabase Cloud)`,
          isDemo: false,
          createdAt: nowIso,
        }),
      ]);
      user.lastLoginAt = nowIso;
      const token = await signJwt({ type: "staff", userId: user.id, roleId: user.roleId }, jwtSecret);
      return jsonResponse({ success: true, data: { token, user: buildStaffProfile({ roles }, user) } });
    }

    if (method === "GET" && path === "/auth/me") {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const [{ data: settingsRows, error: stErr }, { data: userRows, error: uErr }, rolesTableRes] = await Promise.all([
        supabase.from("store_settings").select("id, roles").limit(1),
        supabase.from("users").select("*").eq("id", Number(authPayload.userId)).limit(1),
        supabase.from("roles").select("*").order("id", { ascending: true }).limit(100),
      ]);
      if (stErr) throw stErr;
      if (uErr) throw uErr;
      const user = userRows?.[0];
      if (!user || !user.isActive) return jsonResponse({ success: false, message: "Session invalid." }, 401);
      const roles =
        !rolesTableRes.error && Array.isArray(rolesTableRes.data) && rolesTableRes.data.length > 0
          ? rolesTableRes.data
          : settingsRows?.[0]?.roles || [];
      return jsonResponse({ success: true, data: buildStaffProfile({ roles }, user) });
    }

    if (method === "POST" && path === "/auth/change-password") {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const { data: userRows, error: uErr } = await supabase
        .from("users")
        .select("id, passwordHash, isActive")
        .eq("id", Number(authPayload.userId))
        .limit(1);
      if (uErr) throw uErr;
      const user = userRows?.[0];
      if (!user || !user.isActive) return jsonResponse({ success: false, message: "Session invalid." }, 401);
      const ok = await verifyPassword(String(body.currentPassword || ""), user.passwordHash);
      if (!ok) return jsonResponse({ success: false, message: "Current password is incorrect." }, 400);
      if (String(body.newPassword || "").length < 6) {
        return jsonResponse({ success: false, message: "New password must be at least 6 characters." }, 400);
      }
      const newHash = await hashPassword(String(body.newPassword));
      await supabase.from("users").update({ passwordHash: newHash }).eq("id", user.id);
      return jsonResponse({ success: true, message: "Password updated successfully" });
    }

    if (method === "POST" && path === "/storefront/login") {
      const key = String(body.phoneOrEmail || "").trim().toLowerCase();
      const pass = String(body.password || "");
      const { data: custRows, error: cErr } = await supabase.from("customers").select("*").limit(5000);
      if (cErr) throw cErr;
      const cust = (custRows || []).find(
        (c: any) =>
          c.phone === key ||
          String(c.email || "").toLowerCase() === key ||
          String(c.customerCode || "").toLowerCase() === key
      );
      const ok = cust && (cust.passwordHash || cust.password) && (await verifyPassword(pass, cust.passwordHash || cust.password));
      if (!ok) {
        return jsonResponse({ success: false, message: "Invalid phone/email or password." }, 401);
      }
      const token = await signJwt({ type: "customer", customerId: cust.id }, jwtSecret);
      return jsonResponse({
        success: true,
        data: {
          token,
          customer: {
            ...sanitizeCustomer(cust),
            addresses: cust.addresses || [],
            loyaltyAccount: cust.loyaltyAccount || null,
          },
        },
      });
    }

    if (method === "GET" && path === "/storefront/me") {
      if (!authPayload || authPayload.type !== "customer") {
        return jsonResponse({ success: false, message: "Customer authentication required." }, 401);
      }
      const cid = Number(authPayload.customerId);
      const { data: custRows, error: cErr } = await supabase.from("customers").select("*").eq("id", cid).limit(1);
      if (cErr) throw cErr;
      const cust = custRows?.[0];
      if (!cust) return jsonResponse({ success: false, message: "Customer not found." }, 404);
      return jsonResponse({
        success: true,
        data: {
          ...sanitizeCustomer(cust),
          addresses: cust.addresses || [],
          loyaltyAccount: cust.loyaltyAccount || null,
        },
      });
    }

    if (method === "GET" && path === "/storefront/orders") {
      if (!authPayload || authPayload.type !== "customer") {
        return jsonResponse({ success: false, message: "Customer authentication required." }, 401);
      }
      const cid = Number(authPayload.customerId);
      const [
        { data: orderRows, error: oErr },
        { data: custRows, error: cErr },
        { data: prodRows, error: pErr },
      ] = await Promise.all([
        supabase.from("online_orders").select("*").eq("customerId", cid).order("createdAt", { ascending: false }).limit(200),
        supabase.from("customers").select("id, addresses").eq("id", cid).limit(1),
        supabase.from("products").select("id, name, sku, unitId, imageUrl").limit(5000),
      ]);
      if (oErr) throw oErr;
      if (cErr) throw cErr;
      if (pErr) throw pErr;
      const prodsMap = new Map((prodRows || []).map((p: any) => [p.id, p]));
      const addrMap = new Map(((custRows?.[0]?.addresses) || []).map((a: any) => [a.id, a]));
      const orders = (orderRows || []).map((o: any) => ({
        ...o,
        address: o.addressId ? addrMap.get(o.addressId) || null : null,
        items: (o.items || []).map((it: any) => ({
          ...it,
          product: prodsMap.get(it.productId) || null,
        })),
      }));
      return jsonResponse({ success: true, data: orders });
    }

    // Fast-path: Update Staff Role / Status / Details directly in public.users (avoids loading all 15 tables)
    const empUpdateMatch = path.match(/^\/employees\/(\d+)$/);
    if (method === "PUT" && empUpdateMatch) {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const empId = Number(empUpdateMatch[1]);
      const [
        { data: actorRows, error: actorErr },
        { data: targetRows, error: targetErr },
        rolesTableRes,
        { data: settingsRows, error: stErr },
        { data: maxAuditRows },
      ] = await Promise.all([
        supabase.from("users").select("id, fullName, roleId, isActive").eq("id", Number(authPayload.userId)).limit(1),
        supabase.from("users").select("*").eq("employeeId", empId).limit(1),
        supabase.from("roles").select("*").order("id", { ascending: true }).limit(100),
        supabase.from("store_settings").select("id, roles").limit(1),
        supabase.from("activity_logs").select("id").eq("logType", "AUDIT").order("id", { ascending: false }).limit(1),
      ]);
      if (actorErr) throw actorErr;
      if (targetErr) throw targetErr;
      if (stErr) throw stErr;

      const rolesList =
        !rolesTableRes.error && Array.isArray(rolesTableRes.data) && rolesTableRes.data.length > 0
          ? rolesTableRes.data
          : settingsRows?.[0]?.roles || [];
      const actor = actorRows?.[0];
      const actorProfile = actor && actor.isActive ? buildStaffProfile({ roles: rolesList }, actor) : null;
      if (!actorProfile || (actorProfile.role !== "SUPER_ADMIN" && !actorProfile.permissions.includes("employees.manage"))) {
        return jsonResponse({ success: false, message: "Permission denied." }, 403);
      }

      let targetUser = targetRows?.[0];
      if (!targetUser) {
        const { data: fallbackRows } = await supabase.from("users").select("*").eq("id", empId).limit(1);
        targetUser = fallbackRows?.[0];
      }
      if (!targetUser) {
        return jsonResponse({ success: false, message: "Employee not found." }, 404);
      }

      const prevRole = rolesList.find((r: any) => Number(r.id) === Number(targetUser.roleId)) || null;
      let nextRole = prevRole;
      const updates: Record<string, any> = {};

      if (body.isActive !== undefined) {
        updates.isActive = Boolean(body.isActive);
      }
      if (body.status) {
        updates.empStatus = String(body.status);
      }
      if (body.salary !== undefined) {
        updates.salary = Number(body.salary);
      }
      if (body.department !== undefined) {
        updates.department = String(body.department);
      }
      if (body.roleId !== undefined) {
        const nextRoleId = Number(body.roleId);
        const foundRole = rolesList.find((r: any) => Number(r.id) === nextRoleId);
        if (!foundRole) {
          return jsonResponse({ success: false, message: "Role not found." }, 404);
        }
        if (foundRole.name === "SUPER_ADMIN" && prevRole?.name !== "SUPER_ADMIN") {
          return jsonResponse({ success: false, message: "Cannot assign SUPER_ADMIN role." }, 400);
        }
        nextRole = foundRole;
        updates.roleId = nextRoleId;
        if (
          !body.designation &&
          (!targetUser.designation ||
            targetUser.designation === "Staff" ||
            targetUser.designation === prevRole?.displayName ||
            targetUser.designation === prevRole?.name)
        ) {
          updates.designation = foundRole.displayName || foundRole.name;
        }
      }
      if (body.designation !== undefined && body.designation !== "") {
        updates.designation = String(body.designation);
      }

      const extendedUpdates = {
        ...updates,
        ...(nextRole ? { roleName: nextRole.name, roleDisplayName: nextRole.displayName } : {}),
        updatedAt: new Date().toISOString(),
      };

      let updatedRow: any = null;
      const { data: extData, error: extErr } = await supabase
        .from("users")
        .update(extendedUpdates)
        .eq("id", targetUser.id)
        .select("*")
        .single();

      if (extErr) {
        // Fallback if optional roleName/roleDisplayName/updatedAt columns aren't migrated yet
        const msg = String(extErr.message || "");
        if (msg.includes("column") || msg.includes("schema cache") || extErr.code === "PGRST204" || extErr.code === "42703") {
          const { data: baseData, error: baseErr } = await supabase
            .from("users")
            .update(updates)
            .eq("id", targetUser.id)
            .select("*")
            .single();
          if (baseErr) throw baseErr;
          updatedRow = baseData;
        } else {
          throw extErr;
        }
      } else {
        updatedRow = extData;
      }

      const nextAuditId = (Number(maxAuditRows?.[0]?.id) || 0) + 1;
      const summary =
        body.roleId !== undefined && nextRole
          ? `Changed role for ${updatedRow.fullName} to ${nextRole.displayName}`
          : `Updated status for ${updatedRow.fullName}`;
      await supabase.from("activity_logs").insert({
        uid: `AUDIT:${nextAuditId}`,
        id: nextAuditId,
        logType: "AUDIT",
        userId: actor.id,
        action: "UPDATE",
        module: "EMPLOYEES",
        summary,
        isDemo: false,
        createdAt: new Date().toISOString(),
      });

      return jsonResponse({
        success: true,
        data: {
          id: updatedRow.employeeId ?? updatedRow.id,
          employeeCode: updatedRow.employeeCode || `EMP-${String(updatedRow.employeeId ?? updatedRow.id).padStart(3, "0")}`,
          userId: updatedRow.id,
          designation: updatedRow.designation || nextRole?.displayName || "Staff",
          department: updatedRow.department || "Operations",
          salary: updatedRow.salary ?? 0,
          status: updatedRow.empStatus || "ACTIVE",
          isDemo: Boolean(updatedRow.isDemo),
          user: {
            id: updatedRow.id,
            fullName: updatedRow.fullName,
            email: updatedRow.email,
            phone: updatedRow.phone,
            isActive: updatedRow.isActive,
            lastLoginAt: updatedRow.lastLoginAt,
            roleId: updatedRow.roleId,
            role: nextRole,
          },
        },
      });
    }

    // Fast-path: Update Role Permissions directly in public.roles & store_settings.roles
    const rolePermMatch = path.match(/^\/employees\/roles\/(\d+)\/permissions$/);
    if (method === "PUT" && rolePermMatch) {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const roleId = Number(rolePermMatch[1]);
      const [
        { data: actorRows, error: actorErr },
        { data: settingsRows, error: stErr },
        rolesTableRes,
        { data: maxAuditRows },
      ] = await Promise.all([
        supabase.from("users").select("id, fullName, roleId, isActive").eq("id", Number(authPayload.userId)).limit(1),
        supabase.from("store_settings").select("id, roles, permissions").limit(1),
        supabase.from("roles").select("*").order("id", { ascending: true }).limit(100),
        supabase.from("activity_logs").select("id").eq("logType", "AUDIT").order("id", { ascending: false }).limit(1),
      ]);
      if (actorErr) throw actorErr;
      if (stErr) throw stErr;

      const settingsRow = settingsRows?.[0] || { id: 1, roles: [], permissions: [] };
      const rolesList =
        !rolesTableRes.error && Array.isArray(rolesTableRes.data) && rolesTableRes.data.length > 0
          ? rolesTableRes.data
          : settingsRow.roles || [];
      const actor = actorRows?.[0];
      const actorProfile = actor && actor.isActive ? buildStaffProfile({ roles: rolesList }, actor) : null;
      if (!actorProfile || (actorProfile.role !== "SUPER_ADMIN" && !actorProfile.permissions.includes("settings.manage"))) {
        return jsonResponse({ success: false, message: "Permission denied." }, 403);
      }

      const targetRole = rolesList.find((r: any) => Number(r.id) === roleId);
      if (!targetRole) return jsonResponse({ success: false, message: "Role not found." }, 404);
      if (targetRole.name === "SUPER_ADMIN") {
        return jsonResponse({ success: false, message: "Super Admin permissions cannot be restricted." }, 400);
      }

      const nextPerms = Array.isArray(body.permissionCodes) ? [...body.permissionCodes] : targetRole.permissionCodes || [];
      const nextRoles = rolesList.map((r: any) => (Number(r.id) === roleId ? { ...r, permissionCodes: nextPerms } : r));

      const tasks: Promise<any>[] = [
        supabase.from("store_settings").update({ roles: nextRoles }).eq("id", settingsRow.id || 1),
      ];
      if (!rolesTableRes.error) {
        tasks.push(
          supabase.from("roles").update({ permissionCodes: nextPerms, updatedAt: new Date().toISOString() }).eq("id", roleId)
        );
      }
      const nextAuditId = (Number(maxAuditRows?.[0]?.id) || 0) + 1;
      tasks.push(
        supabase.from("activity_logs").insert({
          uid: `AUDIT:${nextAuditId}`,
          id: nextAuditId,
          logType: "AUDIT",
          userId: actor.id,
          action: "UPDATE",
          module: "ROLES",
          summary: `Updated permissions for ${targetRole.displayName}`,
          isDemo: false,
          createdAt: new Date().toISOString(),
        })
      );
      await Promise.all(tasks);

      return jsonResponse({
        success: true,
        data: { roles: nextRoles, permissions: settingsRow.permissions || [] },
      });
    }

    const db = await loadDbFromSupabase(supabase);

    // 4. Create Staff Employee (hashes password server-side)
    if (method === "POST" && path === "/employees") {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const actor = (db.users || []).find((u: any) => u.id === Number(authPayload.userId) && u.isActive);
      const actorProfile = actor ? buildStaffProfile(db, actor) : null;
      if (!actorProfile || (actorProfile.role !== "SUPER_ADMIN" && !actorProfile.permissions.includes("employees.manage"))) {
        return jsonResponse({ success: false, message: "Permission denied." }, 403);
      }
      const email = String(body.email || "").trim().toLowerCase();
      if (!body.fullName || !email) {
        return jsonResponse({ success: false, message: "Full name and email are required." }, 400);
      }
      if ((db.users || []).some((u: any) => String(u.email).toLowerCase() === email)) {
        return jsonResponse({ success: false, message: "Email is already registered." }, 409);
      }
      const uid = nextId(db.users || []);
      const eid = nextId(db.employees || []);
      const pwHash = await hashPassword(String(body.password || "Password@123"));
      const newUser = {
        id: uid,
        email,
        passwordHash: pwHash,
        fullName: String(body.fullName).trim(),
        phone: body.phone || "",
        roleId: Number(body.roleId),
        isActive: true,
        lastLoginAt: null,
        isDemo: false,
      };
      const newEmp = {
        id: eid,
        employeeCode: `EMP-${String(eid).padStart(3, "0")}`,
        userId: uid,
        designation: body.designation || "Staff",
        department: body.department || "Operations",
        salary: body.salary ? Number(body.salary) : 0,
        status: "ACTIVE",
        isDemo: false,
      };
      const { error: uErr } = await supabase.from("users").insert({
        ...newUser,
        createdAt: new Date().toISOString(),
        employeeId: eid,
        employeeCode: newEmp.employeeCode,
        designation: newEmp.designation,
        department: newEmp.department,
        salary: newEmp.salary,
        empStatus: "ACTIVE",
      });
      if (uErr) throw uErr;
      return jsonResponse({ success: true, data: newEmp });
    }

    // 6. Storefront Customer Register
    if (method === "POST" && path === "/storefront/register") {
      const phone = String(body.phone || "").trim();
      if (!body.fullName || !phone || !body.password) {
        return jsonResponse({ success: false, message: "Full name, phone, and password are required." }, 400);
      }
      if ((db.customers || []).some((c: any) => c.phone === phone)) {
        return jsonResponse({ success: false, message: "Phone number already registered." }, 409);
      }
      const cid = nextId(db.customers || []);
      const pwHash = await hashPassword(String(body.password));
      const cust = {
        id: cid,
        customerCode: `CUST-${String(cid + 1000).padStart(4, "0")}`,
        fullName: String(body.fullName).trim(),
        phone,
        email: body.email || null,
        passwordHash: pwHash,
        creditLimit: 5000,
        isDemo: false,
      };
      const la = {
        id: nextId(db.loyaltyAccounts || []),
        customerId: cid,
        membershipNo: `MEM-${String(cid + 10000).padStart(5, "0")}`,
        tier: "BRONZE",
        pointsBalance: 0,
        lifetimePoints: 0,
        isDemo: false,
      };
      const { error: cErr } = await supabase.from("customers").insert({
        ...cust,
        isActive: true,
        createdAt: new Date().toISOString(),
        addresses: [],
        loyaltyAccount: la,
        loyaltyTransactions: [],
        ledger: [],
      });
      if (cErr) throw cErr;
      const token = await signJwt({ type: "customer", customerId: cid }, jwtSecret);
      return jsonResponse({
        success: true,
        data: { token, customer: { ...sanitizeCustomer(cust), addresses: [], loyaltyAccount: la } },
      });
    }

    // 7. Storefront Customer Addresses & Orders (Customer authenticated)
    if (method === "POST" && path === "/storefront/addresses") {
      if (!authPayload || authPayload.type !== "customer") {
        return jsonResponse({ success: false, message: "Customer authentication required." }, 401);
      }
      const cid = Number(authPayload.customerId);
      if (!body.line1 || !body.pincode) {
        return jsonResponse({ success: false, message: "Address line and pincode are required." }, 400);
      }
      const addr = {
        id: nextId(db.addresses || []),
        customerId: cid,
        label: body.label || "Home",
        line1: String(body.line1).trim(),
        line2: body.line2 || null,
        city: body.city || "Coimbatore",
        state: body.state || "Tamil Nadu",
        pincode: String(body.pincode).trim(),
        isDefault: Boolean(body.isDefault ?? true),
        isDemo: false,
      };
      let addresses = (db.addresses || []).filter((a: any) => a.customerId === cid);
      if (addr.isDefault) {
        addresses = addresses.map((a: any) => ({ ...a, isDefault: false }));
      }
      addresses = [...addresses, addr];
      const { error: aErr } = await supabase.from("customers").update({ addresses }).eq("id", cid);
      if (aErr) throw aErr;
      return jsonResponse({ success: true, data: addr }, 201);
    }

    if (method === "POST" && path === "/storefront/orders") {
      if (!authPayload || authPayload.type !== "customer") {
        return jsonResponse({ success: false, message: "Customer authentication required." }, 401);
      }
      const cid = Number(authPayload.customerId);
      const cust = (db.customers || []).find((c: any) => c.id === cid);
      if (!cust) return jsonResponse({ success: false, message: "Customer not found." }, 404);
      const itemsIn = Array.isArray(body.items) ? body.items : [];
      if (!itemsIn.length) return jsonResponse({ success: false, message: "Cart is empty." }, 400);

      let addressId = body.addressId ? Number(body.addressId) : null;
      let savedAddress: Record<string, any> | null = null;
      if (!addressId && body.newAddress?.line1) {
        addressId = nextId(db.addresses || []);
        savedAddress = {
          id: addressId,
          customerId: cust.id,
          label: body.newAddress.label || "Home",
          line1: String(body.newAddress.line1).trim(),
          city: body.newAddress.city || "Coimbatore",
          state: body.newAddress.state || "Tamil Nadu",
          pincode: body.newAddress.pincode || "641002",
          isDefault: true,
          isDemo: false,
        };
        const existingAddresses = (db.addresses || [])
          .filter((a: any) => a.customerId === cust.id)
          .map((a: any) => ({ ...a, isDefault: false }));
        const { error: addrErr } = await supabase
          .from("customers")
          .update({ addresses: [...existingAddresses, { ...savedAddress, line2: savedAddress.line2 ?? null }] })
          .eq("id", cust.id);
        if (addrErr) throw addrErr;
      }

      const now = new Date();
      const nowIso = now.toISOString();
      let subtotal = 0;
      let taxAmount = 0;
      let itemIdSeq = nextId((db.onlineOrders || []).flatMap((o: any) => o.items || []));
      const requestedByProduct = new Map<number, number>();
      const validLines: Array<{ prod: any; qty: number }> = [];
      for (const it of itemsIn) {
        const prod = (db.products || []).find((p: any) => p.id === Number(it.productId) && p.isActive !== false);
        if (!prod) return jsonResponse({ success: false, message: "Product unavailable." }, 404);
        const qty = roundQty(it.quantity);
        if (qty <= 0) continue;
        const nextReq = roundQty((requestedByProduct.get(prod.id) || 0) + qty);
        requestedByProduct.set(prod.id, nextReq);
        const avail = roundQty(
          (db.batches || [])
            .filter(
              (b: any) =>
                b.productId === prod.id &&
                b.status === "ACTIVE" &&
                (!b.expiryDate || new Date(b.expiryDate) > now)
            )
            .reduce((s: number, b: any) => s + Math.max(0, Number(b.availableQty || 0) - Number(b.reservedQty || 0)), 0)
        );
        if (avail + 1e-6 < nextReq) {
          return jsonResponse({ success: false, message: `Insufficient stock for ${prod.name}. Available: ${avail}.` }, 400);
        }
        validLines.push({ prod, qty });
      }
      if (!validLines.length) return jsonResponse({ success: false, message: "Cart contains no valid items." }, 400);

      const orderId = nextId(db.onlineOrders || []);
      const orderNumber = `ORD-${now.getFullYear()}-${String(1000 + orderId)}`;
      const fulfillmentType = body.fulfillmentType || "DELIVERY";
      const paymentMethod = body.paymentMethod || (fulfillmentType === "PICKUP" ? "PAY_AT_STORE" : "COD");

      let txnIdSeq = nextId(db.inventoryTransactions || []);
      let notifIdSeq = nextId(db.notifications || []);
      const orderItems: any[] = [];
      const itemCosts: number[] = [];
      const invTxnsToInsert: any[] = [];
      const lowStockNotifsToInsert: any[] = [];
      const updatedBatchesMap = new Map<number, any>();
      const unitsMap = new Map((db.units || []).map((u: any) => [u.id, u]));
      const supProdMap = new Map<number, number>();
      (db.supplierProducts || []).forEach((sp: any) => {
        if (!supProdMap.has(sp.productId) || sp.isPreferred) {
          supProdMap.set(sp.productId, sp.supplierId);
        }
      });

      for (const { prod, qty } of validLines) {
        const net = roundMoney(qty * Number(prod.sellingPrice));
        const tax = roundMoney((net * Number(prod.taxRate || 0)) / 100);
        subtotal = roundMoney(subtotal + net);
        taxAmount = roundMoney(taxAmount + tax);

        // Allocate FEFO batches immediately
        let remaining = qty;
        let totalCost = 0;
        const candidates = (db.batches || [])
          .filter(
            (b: any) =>
              b.productId === prod.id &&
              b.status === "ACTIVE" &&
              Number(b.availableQty || 0) > 0 &&
              (!b.expiryDate || new Date(b.expiryDate) > now)
          )
          .sort((a: any, b: any) => {
            if (!a.expiryDate && !b.expiryDate) return a.id - b.id;
            if (!a.expiryDate) return 1;
            if (!b.expiryDate) return -1;
            return new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime();
          });

        for (const batch of candidates) {
          if (remaining <= 0) break;
          const availInBatch = Math.max(0, Number(batch.availableQty || 0) - Number(batch.reservedQty || 0));
          if (availInBatch <= 0) continue;
          const take = Math.min(remaining, availInBatch);
          batch.availableQty = roundQty(Number(batch.availableQty || 0) - take);
          if (batch.availableQty <= 0) batch.status = "DEPLETED";
          remaining = roundQty(remaining - take);
          totalCost += take * Number(batch.costPrice || prod.purchasePrice || 0);
          updatedBatchesMap.set(batch.id, batch);

          invTxnsToInsert.push({
            id: txnIdSeq++,
            productId: prod.id,
            batchId: batch.id,
            type: "SALE_OUT",
            quantityChange: -take,
            balanceAfter: batch.availableQty,
            unitCost: Number(batch.costPrice || 0),
            location: batch.location || "MAIN_STORE",
            referenceType: "ONLINE_ORDER",
            referenceId: orderId,
            reason: `Website order ${orderNumber} by ${cust.fullName}`,
            createdById: null,
            createdAt: nowIso,
            isDemo: false,
          });
        }

        const avgCost = qty > 0 ? roundMoney(totalCost / qty) : Number(prod.purchasePrice || 0);
        itemCosts.push(avgCost || Number(prod.purchasePrice || 0));

        // Check low-stock requirement after deduction
        const postAvail = roundQty(
          (db.batches || [])
            .filter(
              (b: any) =>
                b.productId === prod.id &&
                b.status === "ACTIVE" &&
                (!b.expiryDate || new Date(b.expiryDate) > now)
            )
            .reduce((sum: number, b: any) => sum + Number(b.availableQty || 0), 0)
        );
        const minLevel = Number(prod.minStockLevel ?? 10);
        if (postAvail <= minLevel) {
          const unitShort = unitsMap.get(prod.unitId)?.shortCode || "";
          lowStockNotifsToInsert.push({
            id: notifIdSeq++,
            category: "LOW_STOCK",
            severity: postAvail <= 0 ? "CRITICAL" : "WARNING",
            title: postAvail <= 0 ? `Out of stock: ${prod.name}` : `Low stock: ${prod.name}`,
            message: `${prod.name} (${prod.sku}) has ${postAvail} ${unitShort} left (min: ${minLevel}).`,
            entityType: "PRODUCT",
            entityId: prod.id,
            isRead: false,
            isCompleted: false,
            metadata: { productId: prod.id, productName: prod.name, supplierId: supProdMap.get(prod.id) || null },
            subtasks: [
              { id: "st-1", text: "Review current shelf stock", done: false },
              { id: "st-2", text: "Create supplier Purchase Order", done: false },
            ],
            createdAt: nowIso,
            isDemo: false,
          });
        }

        orderItems.push({
          id: itemIdSeq++,
          productId: prod.id,
          quantity: qty,
          unitPrice: Number(prod.sellingPrice),
          taxRate: Number(prod.taxRate || 0),
          taxAmount: tax,
          totalAmount: roundMoney(net + tax),
        });
      }

      const s = db.settings || {};
      const fee =
        fulfillmentType === "DELIVERY" && subtotal < Number(s.freeDeliveryThreshold ?? 500)
          ? Number(s.deliveryFee ?? 30)
          : 0;
      const totalAmount = roundMoney(subtotal + taxAmount + fee);

      // Persist deducted batches & inventory transactions
      for (const batch of updatedBatchesMap.values()) {
        const { error: bErr } = await supabase
          .from("product_batches")
          .update({ availableQty: batch.availableQty, status: batch.status })
          .eq("id", batch.id);
        if (bErr) throw bErr;
      }
      if (invTxnsToInsert.length) {
        const byProduct = new Map<number, any[]>();
        for (const txn of invTxnsToInsert) {
          if (!byProduct.has(txn.productId)) byProduct.set(txn.productId, []);
          byProduct.get(txn.productId)!.push(txn);
        }
        for (const [productId, txns] of byProduct.entries()) {
          const { data: prodRow, error: pErr } = await supabase
            .from("products")
            .select("inventoryTransactions")
            .eq("id", productId)
            .single();
          if (pErr) throw pErr;
          const merged = [...(prodRow.inventoryTransactions || []), ...txns];
          const { error: tErr } = await supabase.from("products").update({ inventoryTransactions: merged }).eq("id", productId);
          if (tErr) throw tErr;
        }
      }

      // Immediately create linked ONLINE Sale & increment invoice sequence
      const saleId = nextId(db.sales || []);
      const nextInv = Number(s.nextInvoiceNumber || 1001);
      const invPrefix = s.invoicePrefix || "SMS";
      const invNum = `${invPrefix}-${now.getFullYear()}-${String(nextInv).padStart(5, "0")}`;
      if (s.id) {
        await supabase.from("store_settings").update({ nextInvoiceNumber: nextInv + 1 }).eq("id", s.id);
      }
      const fallbackStaffId = (db.users || [])[0]?.id || 1;
      const sale = {
        id: saleId,
        invoiceNumber: invNum,
        customerId: cust.id,
        cashierId: fallbackStaffId,
        channel: "ONLINE",
        status: "COMPLETED",
        subtotal,
        discountAmount: 0,
        loyaltyDiscount: 0,
        taxAmount,
        totalAmount,
        paidAmount: 0,
        creditAmount: 0,
        notes: `Website order ${orderNumber} (${fulfillmentType})`,
        items: orderItems.map((oi: any, idx: number) => ({
          id: saleId * 100 + idx + 1,
          productId: oi.productId,
          quantity: oi.quantity,
          unitPrice: oi.unitPrice,
          costPrice: itemCosts[idx] || 0,
          discountAmount: 0,
          taxRate: oi.taxRate,
          taxAmount: oi.taxAmount,
          totalAmount: oi.totalAmount,
        })),
        payments: [
          {
            id: saleId * 10 + 1,
            method: paymentMethod,
            amount: totalAmount,
            status: "PENDING",
            paidAt: nowIso,
          },
        ],
        returns: [],
        createdAt: nowIso,
        isDemo: false,
      };
      const { error: sErr } = await supabase.from("sales").insert(sale);
      if (sErr) throw sErr;

      const order = {
        id: orderId,
        orderNumber,
        customerId: cust.id,
        addressId,
        fulfillmentType,
        paymentMethod,
        paymentStatus: "PENDING",
        status: "PENDING",
        subtotal,
        taxAmount,
        deliveryFee: fee,
        totalAmount,
        notes: body.notes || null,
        saleId,
        items: orderItems,
        createdAt: nowIso,
        isDemo: false,
      };
      const { error: oErr } = await supabase.from("online_orders").insert(order);
      if (oErr) throw oErr;

      const itemSummary = validLines.slice(0, 3).map((x) => `${x.prod.name} x${x.qty}`).join(", ");
      const notifRows = [
        {
          id: notifIdSeq++,
          category: "ONLINE_ORDER",
          severity: "INFO",
          title: `New Website Order: ${order.orderNumber} (${invNum})`,
          message: `${cust.fullName} ordered ${itemSummary}${validLines.length > 3 ? ` +${validLines.length - 3} more` : ""} (INR ${totalAmount.toFixed(2)}). Stock deducted & daily sales updated.`,
          entityType: "ONLINE_ORDER",
          entityId: order.id,
          isRead: false,
          isCompleted: false,
          metadata: { orderId: order.id, orderNumber: order.orderNumber, saleId, invoiceNumber: invNum, customerId: cust.id, customerName: cust.fullName, totalAmount },
          subtasks: [
            { id: "st-1", text: "Confirm ordered items & pack for dispatch", done: false },
            { id: "st-2", text: "Complete delivery & collect payment", done: false },
          ],
          createdAt: nowIso,
          isDemo: false,
        },
        ...lowStockNotifsToInsert,
      ];
      const activityRows = notifRows.map((n: any) => ({
        uid: `NOTIFICATION:${n.id}`,
        id: n.id,
        logType: "NOTIFICATION",
        category: n.category,
        severity: n.severity,
        title: n.title,
        message: n.message,
        entityType: n.entityType,
        entityId: n.entityId,
        isRead: n.isRead,
        isCompleted: n.isCompleted,
        subtasks: n.subtasks,
        metadata: n.metadata,
        isDemo: n.isDemo,
        createdAt: n.createdAt,
      }));
      const { error: nErr } = await supabase.from("activity_logs").insert(activityRows);
      if (nErr) throw nErr;

      const prodsMap = new Map((db.products || []).map((p: any) => [p.id, p]));
      const addrMap = new Map((db.addresses || []).map((a: any) => [a.id, a]));
      return jsonResponse({
        success: true,
        data: {
          ...order,
          address: savedAddress || (order.addressId ? addrMap.get(order.addressId) || null : null),
          savedAddress,
          items: order.items.map((it: any) => ({ ...it, product: prodsMap.get(it.productId) || null })),
        },
      });
    }

    const storefrontCancelMatch = path.match(/^\/storefront\/orders\/(\d+)\/cancel$/);
    if (method === "POST" && storefrontCancelMatch) {
      if (!authPayload || authPayload.type !== "customer") {
        return jsonResponse({ success: false, message: "Customer authentication required." }, 401);
      }
      const cid = Number(authPayload.customerId);
      const orderId = Number(storefrontCancelMatch[1]);
      const order = (db.onlineOrders || []).find((o: any) => o.id === orderId && o.customerId === cid);
      if (!order) return jsonResponse({ success: false, message: "Order not found." }, 404);
      if (order.status === "CANCELLED") {
        return jsonResponse({ success: false, message: "Order is already cancelled." }, 400);
      }
      if (["DELIVERED", "OUT_FOR_DELIVERY", "READY_FOR_PICKUP"].includes(order.status)) {
        return jsonResponse({ success: false, message: "Order can no longer be cancelled at this stage." }, 400);
      }
      const createdMs = new Date(order.createdAt).getTime();
      if (!Number.isFinite(createdMs) || Date.now() - createdMs > 60 * 1000) {
        return jsonResponse({ success: false, message: "Order cancellation is only allowed within 1 minute of placing it." }, 400);
      }

      const nowIso = new Date().toISOString();
      const reason = String(body.reason || "Cancelled by customer within 1 minute").slice(0, 300);
      const cust = (db.customers || []).find((c: any) => c.id === cid);

      if (order.saleId) {
        const linkedSale = (db.sales || []).find((s: any) => s.id === order.saleId);
        if (linkedSale && linkedSale.status !== "CANCELLED") {
          const updatedPayments = (linkedSale.payments || []).map((p: any) =>
            p.status === "PAID" ? { ...p, status: "REFUNDED" } : p.status === "PENDING" ? { ...p, status: "CANCELLED" } : p
          );
          const { error: sErr } = await supabase
            .from("sales")
            .update({
              status: "CANCELLED",
              cancelledAt: nowIso,
              cancelReason: reason,
              payments: updatedPayments,
            })
            .eq("id", linkedSale.id);
          if (sErr) throw sErr;
        }

        let txnIdSeq = nextId(db.inventoryTransactions || []);
        const batchesById = new Map((db.batches || []).map((b: any) => [b.id, b]));
        const updatedBatches = new Map<number, any>();
        const invTxnsByProduct = new Map<number, any[]>();

        for (const it of order.items || []) {
          let remainingRestore = roundQty(Number(it.quantity));
          const outTxns = (db.inventoryTransactions || []).filter(
            (t: any) =>
              t.referenceType === "ONLINE_ORDER" &&
              t.referenceId === order.id &&
              t.productId === it.productId &&
              t.type === "SALE_OUT"
          );
          for (const txn of outTxns) {
            if (remainingRestore <= 0) break;
            const batch = batchesById.get(txn.batchId);
            if (!batch) continue;
            const addBack = Math.min(remainingRestore, Math.abs(Number(txn.quantityChange || 0)));
            batch.availableQty = roundQty(Number(batch.availableQty || 0) + addBack);
            if (batch.availableQty > 0 && batch.status === "DEPLETED") batch.status = "ACTIVE";
            remainingRestore = roundQty(remainingRestore - addBack);
            updatedBatches.set(batch.id, batch);
            if (!invTxnsByProduct.has(it.productId)) invTxnsByProduct.set(it.productId, []);
            invTxnsByProduct.get(it.productId)!.push({
              id: txnIdSeq++,
              productId: it.productId,
              batchId: batch.id,
              type: "RETURN",
              quantityChange: addBack,
              balanceAfter: batch.availableQty,
              unitCost: Number(batch.costPrice || 0),
              location: batch.location || "MAIN_STORE",
              referenceType: "ONLINE_ORDER_CANCEL",
              referenceId: order.id,
              reason: `Customer cancelled order ${order.orderNumber}`,
              createdById: null,
              createdAt: nowIso,
              isDemo: false,
            });
          }
          if (remainingRestore > 0) {
            const fallback =
              (db.batches || []).find((b: any) => b.productId === it.productId && b.status === "ACTIVE") ||
              (db.batches || []).find((b: any) => b.productId === it.productId);
            if (fallback) {
              fallback.availableQty = roundQty(Number(fallback.availableQty || 0) + remainingRestore);
              if (fallback.availableQty > 0 && fallback.status === "DEPLETED") fallback.status = "ACTIVE";
              updatedBatches.set(fallback.id, fallback);
              if (!invTxnsByProduct.has(it.productId)) invTxnsByProduct.set(it.productId, []);
              invTxnsByProduct.get(it.productId)!.push({
                id: txnIdSeq++,
                productId: it.productId,
                batchId: fallback.id,
                type: "RETURN",
                quantityChange: remainingRestore,
                balanceAfter: fallback.availableQty,
                unitCost: Number(fallback.costPrice || 0),
                location: fallback.location || "MAIN_STORE",
                referenceType: "ONLINE_ORDER_CANCEL",
                referenceId: order.id,
                reason: `Customer cancelled order ${order.orderNumber}`,
                createdById: null,
                createdAt: nowIso,
                isDemo: false,
              });
            }
          }
        }

        for (const batch of updatedBatches.values()) {
          const { error: bErr } = await supabase
            .from("product_batches")
            .update({ availableQty: batch.availableQty, status: batch.status })
            .eq("id", batch.id);
          if (bErr) throw bErr;
        }
        for (const [productId, txns] of invTxnsByProduct.entries()) {
          const { data: prodRow, error: pErr } = await supabase
            .from("products")
            .select("inventoryTransactions")
            .eq("id", productId)
            .single();
          if (pErr) throw pErr;
          const merged = [...(prodRow.inventoryTransactions || []), ...txns];
          const { error: tErr } = await supabase.from("products").update({ inventoryTransactions: merged }).eq("id", productId);
          if (tErr) throw tErr;
        }
      } else if (["CONFIRMED", "PREPARING"].includes(order.status)) {
        for (const it of order.items || []) {
          const batch = (db.batches || []).find((b: any) => b.productId === it.productId && Number(b.reservedQty || 0) > 0);
          if (batch) {
            const release = Math.min(Number(it.quantity), Number(batch.reservedQty || 0));
            const nextResv = roundQty(Number(batch.reservedQty || 0) - release);
            const nextAvail = roundQty(Number(batch.availableQty || 0) + release);
            const { error: bErr } = await supabase
              .from("product_batches")
              .update({ reservedQty: nextResv, availableQty: nextAvail })
              .eq("id", batch.id);
            if (bErr) throw bErr;
          }
        }
      }

      const nextPaymentStatus = order.paymentStatus === "PAID" ? "REFUNDED" : order.paymentStatus;
      const { data: updatedOrder, error: oErr } = await supabase
        .from("online_orders")
        .update({ status: "CANCELLED", cancellationReason: reason, paymentStatus: nextPaymentStatus })
        .eq("id", order.id)
        .select("*")
        .single();
      if (oErr) throw oErr;

      const notifId = nextId(db.notifications || []);
      await supabase.from("activity_logs").insert({
        uid: `NOTIFICATION:${notifId}`,
        id: notifId,
        logType: "NOTIFICATION",
        category: "ONLINE_ORDER",
        severity: "WARNING",
        title: `Order Cancelled by Customer: ${order.orderNumber}`,
        message: `${cust?.fullName || "Customer"} cancelled ${order.orderNumber} within the 1-minute window. Stock has been restored.`,
        entityType: "ONLINE_ORDER",
        entityId: order.id,
        isRead: false,
        isCompleted: false,
        subtasks: [],
        metadata: { orderId: order.id, orderNumber: order.orderNumber, customerId: cid, customerName: cust?.fullName || "Customer" },
        isDemo: false,
        createdAt: nowIso,
      });

      const prodsMap = new Map((db.products || []).map((p: any) => [p.id, p]));
      const addrMap = new Map((db.addresses || []).map((a: any) => [a.id, a]));
      return jsonResponse({
        success: true,
        data: {
          ...updatedOrder,
          address: updatedOrder.addressId ? addrMap.get(updatedOrder.addressId) || null : null,
          items: (updatedOrder.items || []).map((it: any) => ({ ...it, product: prodsMap.get(it.productId) || null })),
        },
      });
    }

    // 8. Authenticated Staff Full Snapshot Read
    if (method === "GET" && path === "/snapshot") {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const user = (db.users || []).find((u: any) => u.id === Number(authPayload.userId) && u.isActive);
      if (!user) return jsonResponse({ success: false, message: "Session invalid." }, 401);
      return jsonResponse({ success: true, data: sanitizeDbForStaff(db) });
    }

    // 9. Authenticated Staff Relational Sync (persists changed ERP tables to Postgres)
    if (method === "POST" && path === "/sync") {
      if (!authPayload || authPayload.type !== "staff") {
        return jsonResponse({ success: false, message: "Authentication required." }, 401);
      }
      const actor = (db.users || []).find((u: any) => u.id === Number(authPayload.userId) && u.isActive);
      if (!actor) return jsonResponse({ success: false, message: "Session invalid." }, 401);
      const profile = buildStaffProfile(db, actor);

      const incoming = body?.data || {};
      const forceReplaceAll = Boolean(body?.forceReplaceAll);
      if (forceReplaceAll && profile.role !== "SUPER_ADMIN" && !profile.permissions.includes("settings.manage")) {
        return jsonResponse({ success: false, message: "Permission denied for full restore." }, 403);
      }

      // Preserve server-side passwordHash on users & customers so client state cannot blank passwords
      const userPwMap = new Map((db.users || []).map((u: any) => [Number(u.id), u.passwordHash]));
      const custPwMap = new Map((db.customers || []).map((c: any) => [Number(c.id), c.passwordHash]));

      const mergedDb: Record<string, any> = { ...db };
      for (const spec of TABLE_ORDER) {
        if (incoming[spec.dbKey] !== undefined) {
          mergedDb[spec.dbKey] = incoming[spec.dbKey];
        }
      }

      mergedDb.users = await Promise.all(
        (mergedDb.users || []).map(async (u: any) => ({
          ...u,
          passwordHash: u.password
            ? await hashPassword(String(u.password))
            : u.passwordHash || userPwMap.get(Number(u.id)) || "",
        }))
      );
      mergedDb.customers = await Promise.all(
        (mergedDb.customers || []).map(async (c: any) => ({
          ...c,
          passwordHash: c.password
            ? await hashPassword(String(c.password))
            : c.passwordHash || custPwMap.get(Number(c.id)) || "",
        }))
      );

      await syncChangesToSupabase(supabase, db, mergedDb, forceReplaceAll);
      return jsonResponse({ success: true, data: sanitizeDbForStaff(mergedDb) });
    }

    return jsonResponse({ success: false, message: `Route not found: ${method} ${path}` }, 404);
  } catch (err: any) {
    console.error("smartmart-api error:", err);
    return jsonResponse({ success: false, message: err?.message || "Internal server error" }, 500);
  }
});
