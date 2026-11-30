import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { revalidateTag, revalidatePath } from 'next/cache';
import { CACHE_TAGS } from '@/lib/data-service';
import { sendTargetedNotification } from '@/lib/activity-actions';

// Server-side admin client — bypasses PostgREST schema cache entirely
const supabaseAdmin = createSupabaseAdmin(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest) {
  try {
    // SECURITY: Authenticate the caller using their JWT session.
    // Never trust a hostId supplied by the client body.
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { propertyPayload } = await request.json();

    if (!propertyPayload || !propertyPayload.title) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // SECURITY: Use the authenticated user's id as hostId — never a client-supplied value.
    const hostId = user.id;

    const payloadWithHost = {
      ...propertyPayload,
      name: propertyPayload.name || propertyPayload.title || '',
      title: propertyPayload.title || propertyPayload.name || '',
      host_id: hostId,
      // Host listings are published immediately; they do not require admin review.
      status: 'active',
    };

    // Insert property
    const { data: property, error: propError } = await supabaseAdmin
      .from('properties')
      .insert(payloadWithHost)
      .select()
      .single();

    if (propError || !property) {
      console.error('API: Error creating property:', propError);
      return NextResponse.json({ error: propError?.message || 'Failed to create property' }, { status: 500 });
    }

    // Automatically create sub-units (rooms/floors/beds) based on total_rooms
    // Skip for single-unit property types where sub-unit management is not applicable
    const singleUnitTypes = ['Home Stay', 'Villa'];
    const isEntireBuyout = (property.tier === 'Resort' && property.room_types?.includes('Entire Resort')) ||
                           (property.tier === 'Apartment' && property.room_types?.includes('Entire Apartment'));
    const isSingleUnit = singleUnitTypes.includes(property.tier || '') || isEntireBuyout;
    const isTent = property.tier === 'Tent';
    const isApartment = property.tier === 'Apartment';
    const isDormitory = property.tier === 'Dormitory';
    const totalRooms = property.total_rooms || 1;
    const unitLabel = isTent ? 'Tent' : isApartment ? 'Floor' : isDormitory ? 'Bed' : 'Room';

    if (!isSingleUnit && totalRooms > 0) {
      const roomTypeCounts: Record<string, number> = property.room_type_counts || {};
      const roomTypes: string[] = property.room_types || [];

      const roomsToInsert: { property_id: string; name: string; status: string; room_type: string | null; room_amenities: any }[] = [];

      const hasDistributedCounts = Object.keys(roomTypeCounts).length > 0 &&
        Object.values(roomTypeCounts).some((v: number) => v > 0);

      if (hasDistributedCounts) {
        // Distribute rooms per type based on room_type_counts
        let roomIndex = 1;
        for (const [roomType, count] of Object.entries(roomTypeCounts)) {
          const amenities = (property.room_type_amenities && property.room_type_amenities[roomType]) || [];
          for (let i = 0; i < count; i++) {
            roomsToInsert.push({
              property_id: property.id,
              name: count > 1 ? `${roomType} - Unit ${i + 1}` : roomType,
              status: 'available',
              room_type: roomType,
              room_amenities: amenities,
            });
            roomIndex++;
          }
        }
      } else {
        // Fallback: all rooms get the first room type
        const defaultRoomType = roomTypes.length > 0 ? roomTypes[0] : null;
        const defaultRoomAmenities = (defaultRoomType && property.room_type_amenities && property.room_type_amenities[defaultRoomType])
          ? property.room_type_amenities[defaultRoomType]
          : [];

        for (let i = 0; i < totalRooms; i++) {
          roomsToInsert.push({
            property_id: property.id,
            name: `${unitLabel} ${i + 1}`,
            status: 'available',
            room_type: defaultRoomType,
            room_amenities: defaultRoomAmenities,
          });
        }
      }

      const { error: roomsError } = await supabaseAdmin
        .from('rooms')
        .insert(roomsToInsert);

      if (roomsError) {
        console.error('API: Error creating rooms:', roomsError);
        // We still consider property creation successful
      }
    }

    // Invalidate caches to ensure lists reflect the update
    revalidateTag(CACHE_TAGS.properties);
    revalidateTag(CACHE_TAGS.host_properties(hostId));
    revalidatePath('/homepage', 'page');
    revalidatePath('/', 'layout');

    // Real-time notifications for Host and Admin
    try {
      const propName = property.title || property.name || 'Listing';
      await sendTargetedNotification({
        type: 'new_property',
        title: '🎉 Listing Published!',
        message: `"${propName}" is now live on StayCool for guest bookings.`,
        status: 'success',
        userId: hostId,
        targetRole: 'host',
        url: '/host-dashboard',
      });
      await sendTargetedNotification({
        type: 'new_property',
        title: '🏨 New Listing Added',
        message: `A host listed a new property: "${propName}".`,
        status: 'info',
        userId: null,
        targetRole: 'admin',
        url: '/admin-panel',
      });
    } catch (notifErr) {
      console.warn('Property creation notification note:', notifErr);
    }

    return NextResponse.json({ data: property });
  } catch (err) {
    console.error('API: Unexpected error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
