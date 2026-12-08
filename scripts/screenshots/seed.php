<?php
/**
 * Demo content for the WordPress.org screenshots (scripts/screenshots/capture.js).
 *
 * Runs inside a throwaway WordPress Playground site. Everything here is made up:
 * "Maple Street Studio" is a fictional company, and no images are used.
 */
if ( ! defined( 'ABSPATH' ) ) {
	require '/wordpress/wp-load.php';
}

update_option( 'blogname', 'Maple Street Studio' );
update_option( 'blogdescription', 'Planning tools for small teams' );

// Pages the menus link to, so every link has a real destination.
function abmm_shots_page( $title, $slug, $content = '', $parent = 0 ) {
	$existing = get_page_by_path( $parent ? get_post_field( 'post_name', $parent ) . '/' . $slug : $slug );
	if ( $existing ) {
		return $existing->ID;
	}
	return wp_insert_post(
		array(
			'post_type'    => 'page',
			'post_status'  => 'publish',
			'post_title'   => $title,
			'post_name'    => $slug,
			'post_parent'  => $parent,
			'post_content' => $content,
		)
	);
}

$intro = '<!-- wp:heading {"level":1} --><h1 class="wp-block-heading">Plan the week your team actually has</h1><!-- /wp:heading -->'
	. '<!-- wp:paragraph {"fontSize":"large"} --><p class="has-large-font-size">Boards, calendars and reports that fit how small teams work. Start with a template, invite your people and see the whole week at a glance.</p><!-- /wp:paragraph -->'
	. '<!-- wp:paragraph --><p>Maple Street Studio keeps projects, time and client notes in one place, so Monday planning takes minutes instead of an afternoon.</p><!-- /wp:paragraph -->';
$home = abmm_shots_page( 'Home', 'home', $intro );
update_option( 'show_on_front', 'page' );
update_option( 'page_on_front', $home );

$journal_intro = '<!-- wp:heading {"level":1} --><h1 class="wp-block-heading">Notes on calmer, better-planned work</h1><!-- /wp:heading -->'
	. '<!-- wp:paragraph {"fontSize":"large"} --><p class="has-large-font-size">Essays, field guides and team stories from the Maple Street Journal.</p><!-- /wp:paragraph -->'
	. '<!-- wp:paragraph --><p>New pieces every Thursday: how small studios run their week, what they plan for and what they leave out.</p><!-- /wp:paragraph -->';
$journal = abmm_shots_page( 'Journal', 'journal', $journal_intro );

$pages = array();
foreach ( array( 'Features', 'Pricing', 'Customers', 'About', 'Contact', 'Help center', 'Sign up' ) as $title ) {
	$pages[ sanitize_title( $title ) ] = abmm_shots_page( $title, sanitize_title( $title ), '<!-- wp:paragraph --><p>' . esc_html( $title ) . ' page.</p><!-- /wp:paragraph -->' );
}
$url = function ( $path ) {
	return home_url( '/' . trim( $path, '/' ) . '/' );
};
$link = function ( $label, $icon, $description, $path ) use ( $url ) {
	return array( 'label' => $label, 'icon' => $icon, 'description' => $description, 'url' => $url( $path ) );
};

// A family look (Minimal, Editorial, Bold or Glass) in a light, dark or auto theme.
$with_look = function ( $look, $theme = 'light', $extra = array() ) {
	return array_merge( ABMM_Data::new_menu_settings(), array( 'look' => $look, 'theme' => $theme, 'look_accent' => ABMM_Data::FAMILY_ACCENT ), $extra );
};

// Main navigation: a product company header, shown in the Glass look.
$main = array(
	'title' => 'Main navigation',
	'items' => array(
		array(
			'id' => 'product', 'label' => 'Product', 'url' => $url( 'features' ), 'type' => 'mega', 'mega_style' => 'platforms', 'columns' => 2,
			'categories' => array(
				array(
					'id' => 'plan', 'title' => 'Plan', 'description' => 'Boards, calendars and goals', 'icon' => 'calendar',
					'groups' => array(
						array( 'title' => 'Organize', 'links' => array(
							$link( 'Project boards', 'grid', 'Drag work from idea to done', 'features/boards' ),
							$link( 'Team calendar', 'calendar', 'Everyone\'s week in one view', 'features/calendar' ),
							$link( 'Goals', 'rocket', 'Link daily tasks to the big picture', 'features/goals' ),
						) ),
						array( 'title' => 'Track', 'links' => array(
							$link( 'Time tracking', 'clock', 'One-click timers on any task', 'features/time' ),
							$link( 'Reports', 'chart', 'Weekly summaries you can share', 'features/reports' ),
						) ),
					),
				),
				array(
					'id' => 'collaborate', 'title' => 'Collaborate', 'description' => 'Work together, in one place', 'icon' => 'users',
					'groups' => array(
						array( 'title' => 'Together', 'links' => array(
							$link( 'Shared docs', 'document', 'Briefs and notes next to the work', 'features/docs' ),
							$link( 'Client portal', 'briefcase', 'Share progress without the email', 'features/portal' ),
						) ),
						array( 'title' => 'Stay in the loop', 'links' => array(
							$link( 'Notifications', 'bell', 'Only the updates that matter', 'features/notifications' ),
							$link( 'Approvals', 'check-circle', 'Sign-off in a single click', 'features/approvals' ),
						) ),
					),
				),
				array(
					'id' => 'admin', 'title' => 'Security', 'description' => 'Controls for growing teams', 'icon' => 'shield',
					'groups' => array(
						array( 'title' => 'Control', 'links' => array(
							$link( 'Roles and access', 'key', 'Decide who sees what', 'features/roles' ),
							$link( 'Single sign-on', 'lock', 'Log in with your work account', 'features/sso' ),
						) ),
						array( 'title' => 'Data', 'links' => array(
							$link( 'Backups', 'database', 'Daily copies you can restore', 'features/backups' ),
							$link( 'Integrations', 'link', 'Connect the tools you already use', 'features/integrations' ),
						) ),
					),
				),
			),
		),
		array(
			'id' => 'resources', 'label' => 'Resources', 'url' => $url( 'help-center' ), 'type' => 'mega', 'mega_style' => 'features', 'columns' => 2,
			'links' => array(
				$link( 'Help center', 'search-gear', 'Answers to common questions', 'help-center' ),
				$link( 'Templates', 'clipboard', 'Ready-made boards to copy', 'help-center/templates' ),
				$link( 'Customer stories', 'star', 'How studios plan their week', 'customers' ),
				$link( 'Webinars', 'monitor', 'Live walkthroughs every month', 'help-center/webinars' ),
			),
		),
		array( 'id' => 'customers', 'label' => 'Customers', 'url' => $url( 'customers' ), 'type' => 'link' ),
		array( 'id' => 'pricing', 'label' => 'Pricing', 'url' => $url( 'pricing' ), 'type' => 'link' ),
		array( 'id' => 'journal', 'label' => 'Journal', 'url' => $url( 'journal' ), 'type' => 'link' ),
	),
	'brand'    => array( 'show' => true, 'title' => 'Maple Street', 'url' => home_url( '/' ) ),
	'cta'      => array( 'show' => true, 'label' => 'Start free trial', 'url' => $url( 'sign-up' ) ),
	'settings' => $with_look( 'glass', 'light', array( 'mobile_enhancements' => true ) ),
);

// Journal navigation: a publication header, shown in the Editorial look, dark theme.
$journal_menu = array(
	'title' => 'Journal navigation',
	'items' => array(
		array(
			'id' => 'topics', 'label' => 'Topics', 'url' => $url( 'journal' ), 'type' => 'mega', 'mega_style' => 'platforms', 'columns' => 2,
			'categories' => array(
				array(
					'id' => 'planning', 'title' => 'Planning', 'description' => 'Weeks, quarters and roadmaps', 'icon' => 'calendar',
					'groups' => array(
						array( 'title' => 'Essays', 'links' => array(
							$link( 'The four-day planning week', 'clock', 'What one studio dropped, and why', 'journal/four-day-week' ),
							$link( 'Roadmaps people read', 'map-pin', 'Shorter plans, clearer choices', 'journal/roadmaps' ),
							$link( 'Saying no to good ideas', 'lightbulb', 'A guide to a shorter backlog', 'journal/saying-no' ),
						) ),
						array( 'title' => 'Field guides', 'links' => array(
							$link( 'Running a Monday kickoff', 'users', 'A 20-minute agenda that works', 'journal/kickoff' ),
							$link( 'Quarterly planning kit', 'clipboard', 'Worksheets and a checklist', 'journal/quarterly-kit' ),
						) ),
					),
				),
				array(
					'id' => 'teams', 'title' => 'Teams', 'description' => 'How small teams work well', 'icon' => 'users',
					'groups' => array(
						array( 'title' => 'Stories', 'links' => array(
							$link( 'A bakery that plans in pencil', 'heart', 'Paper first, software second', 'journal/bakery' ),
							$link( 'Remote, but not alone', 'globe', 'Three studios, five time zones', 'journal/remote' ),
						) ),
						array( 'title' => 'Interviews', 'links' => array(
							$link( 'The studio manager\'s week', 'briefcase', 'Seven days, one calendar', 'journal/studio-manager' ),
							$link( 'Notes from a print shop', 'document', 'Deadlines you can touch', 'journal/print-shop' ),
						) ),
					),
				),
				array(
					'id' => 'tools', 'title' => 'Tools', 'description' => 'Reviews and how-tos', 'icon' => 'settings',
					'groups' => array(
						array( 'title' => 'How-tos', 'links' => array(
							$link( 'Better weekly reports', 'chart', 'Five numbers worth sharing', 'journal/weekly-reports' ),
							$link( 'Calendar hygiene', 'calendar', 'Fewer meetings, same results', 'journal/calendar-hygiene' ),
						) ),
					),
				),
			),
		),
		array( 'id' => 'latest', 'label' => 'Latest', 'url' => $url( 'journal' ), 'type' => 'link' ),
		array( 'id' => 'newsletter', 'label' => 'Newsletter', 'url' => $url( 'journal/newsletter' ), 'type' => 'link' ),
		array( 'id' => 'about-journal', 'label' => 'About', 'url' => $url( 'about' ), 'type' => 'link' ),
	),
	'brand'    => array( 'show' => true, 'title' => 'Maple Street Journal', 'url' => $url( 'journal' ) ),
	'cta'      => array( 'show' => true, 'label' => 'Subscribe', 'url' => $url( 'journal/newsletter' ) ),
	'settings' => $with_look( 'editorial', 'dark', array( 'uppercase_cats' => true ) ),
);

// A small footer menu, not placed yet, so the dashboard shows more than one state.
$footer = array(
	'title' => 'Footer links',
	'items' => array(
		array( 'id' => 'about', 'label' => 'About', 'url' => $url( 'about' ), 'type' => 'link' ),
		array( 'id' => 'contact', 'label' => 'Contact', 'url' => $url( 'contact' ), 'type' => 'link' ),
		array( 'id' => 'help', 'label' => 'Help center', 'url' => $url( 'help-center' ), 'type' => 'link' ),
	),
	'settings' => $with_look( 'minimal' ),
);

$data = ABMM_Data::instance();
$data->replace_all(
	array(
		'menu_main'    => $data->sanitize_menu( $main ),
		'menu_journal' => $data->sanitize_menu( $journal_menu ),
		'menu_footer'  => $data->sanitize_menu( $footer ),
	)
);

// Twenty Twenty-Five header: the Ashbi block in place of the theme's navigation.
$theme = get_stylesheet();
$block = function ( $id ) {
	return '<!-- wp:group {"align":"full","layout":{"type":"default"}} --><div class="wp-block-group alignfull"><!-- wp:ashbi-mega-menu/mega-menu {"menuId":"' . $id . '","align":"full"} /--></div><!-- /wp:group -->';
};
function abmm_shots_template( $type, $slug, $title, $content, $theme, $area = '' ) {
	$existing = get_posts( array( 'post_type' => $type, 'name' => $slug, 'post_status' => 'any', 'numberposts' => 1, 'tax_query' => array( array( 'taxonomy' => 'wp_theme', 'field' => 'name', 'terms' => $theme ) ) ) );
	foreach ( $existing as $post ) {
		wp_delete_post( $post->ID, true );
	}
	$id = wp_insert_post( array( 'post_type' => $type, 'post_status' => 'publish', 'post_name' => $slug, 'post_title' => $title, 'post_content' => $content ) );
	wp_set_object_terms( $id, $theme, 'wp_theme' );
	if ( $area ) {
		wp_set_object_terms( $id, $area, 'wp_template_part_area' );
	}
	return $id;
}
abmm_shots_template( 'wp_template_part', 'header', 'Header', $block( 'menu_main' ), $theme, 'header' );
abmm_shots_template( 'wp_template_part', 'header-journal', 'Journal header', $block( 'menu_journal' ), $theme, 'header' );
// The Journal page uses its own header through the page-{slug} template.
abmm_shots_template(
	'wp_template',
	'page-journal',
	'Journal page',
	'<!-- wp:template-part {"slug":"header-journal","tagName":"header"} /-->'
	. '<!-- wp:group {"tagName":"main","layout":{"type":"constrained"},"style":{"spacing":{"padding":{"top":"var:preset|spacing|50"}}}} --><main class="wp-block-group" style="padding-top:var(--wp--preset--spacing--50)"><!-- wp:post-content {"layout":{"type":"constrained"}} /--></main><!-- /wp:group -->',
	$theme
);

// Skip the first-run guide card on the dashboard; the demo is already set up.
update_user_option( 1, ABMM_Admin::SETUP_GUIDE_META, array( 'verified' => true, 'dismissed' => true ) );

echo "Seeded Maple Street Studio demo menus.\n";

// Visitor views without the admin toolbar (Playground keeps the admin signed in).
update_user_meta( 1, 'show_admin_bar_front', 'false' );
