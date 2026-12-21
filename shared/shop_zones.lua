-- Shop zone checks shared by the barber, clothing and tattoo modules. The server uses them to refuse a paid
-- purchase made outside every shop of the module.

-- Extra distance allowed on the server, for the position lag between the client and the server.
SHOP_ZONE_TOLERANCE = 2.0

--- Returns true when the 2D point lies inside the polygon (even-odd rule).
function IsPointInPolygon(x, y, points)
    local inside, j = false, #points
    for i = 1, #points do
        local current, previous = points[i], points[j]
        if (current.y > y) ~= (previous.y > y) and x < (previous.x - current.x) * (y - current.y) / (previous.y - current.y) + current.x then
            inside = not inside
        end
        j = i
    end
    return inside
end

--- Returns the 2D distance from a point to the closest edge of a polygon.
local function distanceToPolygonEdge(x, y, points)
    local closest, j = math.huge, #points
    for i = 1, #points do
        local startPoint, endPoint = points[j], points[i]
        local edgeX, edgeY = endPoint.x - startPoint.x, endPoint.y - startPoint.y
        local lengthSquared = edgeX * edgeX + edgeY * edgeY
        local t = lengthSquared > 0 and ((x - startPoint.x) * edgeX + (y - startPoint.y) * edgeY) / lengthSquared or 0
        t = math.max(0, math.min(1, t))
        local deltaX, deltaY = x - (startPoint.x + t * edgeX), y - (startPoint.y + t * edgeY)
        closest = math.min(closest, math.sqrt(deltaX * deltaX + deltaY * deltaY))
        j = i
    end
    return closest
end

--- Returns true when coords are inside the shop: its radius, its polygon (with minZ / maxZ), or within
--- interactDistance of its coords when it has no zone. tolerance widens every limit (0 when omitted).
function IsInsideShopZone(shop, coords, interactDistance, tolerance)
    tolerance = tolerance or 0.0
    local zone = shop.zone
    if not zone or (not zone.radius and type(zone.points) ~= 'table') then
        return #(coords - shop.coords) < (interactDistance or 0.0) + tolerance
    end
    if zone.radius then return #(coords - shop.coords) < zone.radius + tolerance end
    if coords.z < (zone.minZ or -1000.0) - tolerance or coords.z > (zone.maxZ or 1000.0) + tolerance then return false end
    if IsPointInPolygon(coords.x, coords.y, zone.points) then return true end
    return tolerance > 0 and #zone.points > 0 and distanceToPolygonEdge(coords.x, coords.y, zone.points) <= tolerance
end

--- Returns true when coords are inside one of the shops, with the server tolerance.
function IsInsideShop(coords, shops, interactDistance)
    if not coords then return false end
    for _, shop in ipairs(shops or {}) do
        if IsInsideShopZone(shop, coords, interactDistance, SHOP_ZONE_TOLERANCE) then return true end
    end
    return false
end
